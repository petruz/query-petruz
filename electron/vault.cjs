// Encrypted credential vault protected by an application-wide master password.
//
// - The master password is stretched with scrypt into a 256-bit key; secrets are stored with
//   AES-256-GCM (authenticated: a wrong password or a tampered file fails to decrypt).
// - The decrypted key and secrets only ever live in the main process. The renderer can store,
//   replace or remove a secret, and ask whether one is saved, but can never read it back.
// - "Remember on this computer" stores the derived key encrypted with Electron safeStorage
//   (macOS Keychain, Windows DPAPI, Linux libsecret/kwallet). It is not offered when Linux has
//   no keyring and safeStorage would fall back to a hard-coded key.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { safeStorage } = require('electron');

const VAULT_VERSION = 1;
const KDF = { N: 2 ** 17, r: 8, p: 1, keyLength: 32 };
const SCRYPT_MAXMEM = 256 * 1024 * 1024;
const MIN_MASTER_LENGTH = 8;
const SECRET_FIELDS = ['password', 'sshPassword'];

function deriveKey(master, salt, kdf = KDF) {
    return new Promise((resolve, reject) => {
        crypto.scrypt(master.normalize('NFC'), salt, kdf.keyLength, { N: kdf.N, r: kdf.r, p: kdf.p, maxmem: SCRYPT_MAXMEM },
            (error, key) => (error ? reject(error) : resolve(key)));
    });
}

function encrypt(key, plaintext) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ct: ct.toString('base64') };
}

function decrypt(key, box) {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(box.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(box.ct, 'base64')), decipher.final()]).toString('utf8');
}

function writeFileAtomic(file, data) {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, data, { mode: 0o600 });
    fs.renameSync(tmp, file);
}

function checkMaster(master) {
    if (typeof master !== 'string' || master.length < MIN_MASTER_LENGTH) {
        throw new Error(`The master password must be at least ${MIN_MASTER_LENGTH} characters long.`);
    }
}

// KDF parameters read from an imported file are untrusted: bound them to avoid huge allocations.
function checkImportedKdf(kdf) {
    const ok = kdf && kdf.alg === 'scrypt' && typeof kdf.salt === 'string'
        && Number.isInteger(kdf.N) && kdf.N >= 2 ** 14 && kdf.N <= 2 ** 20 && (kdf.N & (kdf.N - 1)) === 0
        && Number.isInteger(kdf.r) && kdf.r >= 1 && kdf.r <= 16
        && Number.isInteger(kdf.p) && kdf.p >= 1 && kdf.p <= 4
        && kdf.keyLength === 32;
    if (!ok) throw new Error('Unsupported or corrupted password section in the connections file.');
}

function createVault(userDataDir) {
    const vaultFile = path.join(userDataDir, 'vault.json');
    const rememberFile = path.join(userDataDir, 'vault.key');
    let key = null;       // Buffer while unlocked
    let kdfParams = null; // { salt, N, r, p, keyLength } of the current vault
    let secrets = null;   // { [connectionId]: { password?, sshPassword? } } while unlocked

    const exists = () => fs.existsSync(vaultFile);

    async function canRemember() {
        if (!(await safeStorage.isAsyncEncryptionAvailable())) return false;
        if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text') return false;
        return true;
    }

    function persist() {
        const document = {
            version: VAULT_VERSION,
            kdf: { alg: 'scrypt', ...kdfParams },
            data: encrypt(key, JSON.stringify({ secrets })),
        };
        writeFileAtomic(vaultFile, JSON.stringify(document, null, 2));
    }

    async function setRemember(remember) {
        if (remember && (await canRemember())) writeFileAtomic(rememberFile, await safeStorage.encryptStringAsync(key.toString('base64')));
        else fs.rmSync(rememberFile, { force: true });
    }

    function openWithKey(candidate) {
        const document = JSON.parse(fs.readFileSync(vaultFile, 'utf8'));
        const payload = JSON.parse(decrypt(candidate, document.data)); // throws on wrong key
        const { alg, ...params } = document.kdf;
        key = candidate;
        kdfParams = params;
        secrets = payload.secrets || {};
    }

    async function tryRememberedKey() {
        if (key || !exists() || !fs.existsSync(rememberFile) || !(await canRemember())) return;
        try {
            const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(fs.readFileSync(rememberFile));
            openWithKey(Buffer.from(result, 'base64'));
            if (shouldReEncrypt) await setRemember(true);
        } catch {
            fs.rmSync(rememberFile, { force: true }); // stale or from another machine/user
        }
    }

    function requireUnlocked() {
        if (!key) throw new Error('The credential vault is locked.');
    }

    return {
        async status() {
            await tryRememberedKey();
            return {
                exists: exists(),
                unlocked: Boolean(key),
                canRemember: await canRemember(),
                remembered: fs.existsSync(rememberFile),
                minLength: MIN_MASTER_LENGTH,
            };
        },

        async create(master, remember) {
            if (exists()) throw new Error('A credential vault already exists.');
            checkMaster(master);
            const salt = crypto.randomBytes(16);
            kdfParams = { salt: salt.toString('base64'), N: KDF.N, r: KDF.r, p: KDF.p, keyLength: KDF.keyLength };
            key = await deriveKey(master, salt);
            secrets = {};
            persist();
            await setRemember(remember);
            return this.status();
        },

        async unlock(master, remember) {
            if (!exists()) throw new Error('No credential vault exists yet.');
            const { kdf } = JSON.parse(fs.readFileSync(vaultFile, 'utf8'));
            const candidate = await deriveKey(String(master ?? ''), Buffer.from(kdf.salt, 'base64'), kdf);
            try {
                openWithKey(candidate);
            } catch {
                throw new Error('Wrong master password.');
            }
            await setRemember(remember);
            return this.status();
        },

        async changeMaster(current, next) {
            requireUnlocked();
            const document = JSON.parse(fs.readFileSync(vaultFile, 'utf8'));
            const check = await deriveKey(String(current ?? ''), Buffer.from(document.kdf.salt, 'base64'), document.kdf);
            if (!crypto.timingSafeEqual(check, key)) throw new Error('The current master password is wrong.');
            checkMaster(next);
            const salt = crypto.randomBytes(16);
            const newKey = await deriveKey(next, salt);
            const wasRemembered = fs.existsSync(rememberFile);
            key = newKey;
            kdfParams = { salt: salt.toString('base64'), N: KDF.N, r: KDF.r, p: KDF.p, keyLength: KDF.keyLength };
            persist();
            await setRemember(wasRemembered); // re-encrypts the remembered key, or keeps it absent
            return this.status();
        },

        // Turns "remember on this computer" on or off while the vault is unlocked.
        async setRemembered(remember) {
            requireUnlocked();
            if (remember && !(await canRemember())) throw new Error('This system has no secure key storage available.');
            await setRemember(Boolean(remember));
            return this.status();
        },

        // Forgotten master password: drop every stored secret (connections themselves are kept).
        reset() {
            fs.rmSync(vaultFile, { force: true });
            fs.rmSync(rememberFile, { force: true });
            key = null;
            kdfParams = null;
            secrets = null;
            return this.status();
        },

        // values: { password?, sshPassword? } — a non-empty string replaces, null removes,
        // anything else (undefined / '') leaves the saved value unchanged.
        setSecrets(connectionId, values = {}) {
            requireUnlocked();
            if (typeof connectionId !== 'string' || !connectionId) throw new Error('Invalid connection id.');
            const entry = { ...(secrets[connectionId] || {}) };
            for (const field of SECRET_FIELDS) {
                const value = values[field];
                if (value === null) delete entry[field];
                else if (typeof value === 'string' && value !== '') entry[field] = value;
            }
            if (Object.keys(entry).length) secrets[connectionId] = entry;
            else delete secrets[connectionId];
            persist();
            return true;
        },

        deleteSecrets(connectionId) {
            requireUnlocked();
            if (secrets[connectionId]) {
                delete secrets[connectionId];
                persist();
            }
            return true;
        },

        // Which secrets are saved, never their values.
        savedFlags(connectionIds = []) {
            requireUnlocked();
            return Object.fromEntries(connectionIds.map((id) => [id, Object.fromEntries(
                SECRET_FIELDS.map((field) => [field, Boolean(secrets[id]?.[field])]),
            )]));
        },

        // Encrypts the secrets of the given connections with a password chosen for the export file.
        async exportSecrets(connectionIds = [], exportPassword) {
            requireUnlocked();
            checkMaster(exportPassword);
            const subset = Object.fromEntries(connectionIds.filter((id) => secrets[id]).map((id) => [id, secrets[id]]));
            const salt = crypto.randomBytes(16);
            const exportKey = await deriveKey(exportPassword, salt);
            return {
                kdf: { alg: 'scrypt', salt: salt.toString('base64'), N: KDF.N, r: KDF.r, p: KDF.p, keyLength: KDF.keyLength },
                data: encrypt(exportKey, JSON.stringify({ secrets: subset })),
                count: Object.keys(subset).length,
            };
        },

        // Decrypts the password section of an exported file and stores it in the vault.
        async importSecrets(box, exportPassword) {
            requireUnlocked();
            checkImportedKdf(box?.kdf);
            const importKey = await deriveKey(String(exportPassword ?? ''), Buffer.from(box.kdf.salt, 'base64'), box.kdf);
            let payload;
            try {
                payload = JSON.parse(decrypt(importKey, box.data));
            } catch {
                throw new Error('Wrong export password.');
            }
            let count = 0;
            for (const [id, entry] of Object.entries(payload.secrets || {})) {
                const clean = Object.fromEntries(SECRET_FIELDS
                    .filter((field) => typeof entry?.[field] === 'string' && entry[field] !== '')
                    .map((field) => [field, entry[field]]));
                if (Object.keys(clean).length) {
                    secrets[id] = clean;
                    count += 1;
                }
            }
            persist();
            return count;
        },

        // Drops secrets of connections that no longer exist (e.g. after loading a connections file).
        pruneSecrets(keepIds = []) {
            requireUnlocked();
            const keep = new Set(keepIds);
            const stale = Object.keys(secrets).filter((id) => !keep.has(id));
            stale.forEach((id) => delete secrets[id]);
            if (stale.length) persist();
            return stale.length;
        },

        // Fills the passwords of connection params before they reach the sidecar.
        // A typed (non-empty) password wins; null means "explicitly none"; otherwise the saved one.
        withSecrets(params = {}) {
            requireUnlocked();
            const saved = (typeof params.id === 'string' && secrets[params.id]) || {};
            const merged = { ...params };
            for (const field of SECRET_FIELDS) {
                const typed = params[field];
                merged[field] = typed === null ? '' : (typeof typed === 'string' && typed !== '' ? typed : (saved[field] || ''));
            }
            return merged;
        },
    };
}

module.exports = { createVault };
