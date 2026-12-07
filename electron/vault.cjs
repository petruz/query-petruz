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

function createVault(userDataDir) {
    const vaultFile = path.join(userDataDir, 'vault.json');
    const rememberFile = path.join(userDataDir, 'vault.key');
    let key = null;       // Buffer while unlocked
    let kdfParams = null; // { salt, N, r, p, keyLength } of the current vault
    let secrets = null;   // { [connectionId]: { password?, sshPassword? } } while unlocked

    const exists = () => fs.existsSync(vaultFile);

    function canRemember() {
        if (!safeStorage.isEncryptionAvailable()) return false;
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

    function setRemember(remember) {
        if (remember && canRemember()) writeFileAtomic(rememberFile, safeStorage.encryptString(key.toString('base64')));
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

    function tryRememberedKey() {
        if (key || !exists() || !fs.existsSync(rememberFile) || !canRemember()) return;
        try {
            openWithKey(Buffer.from(safeStorage.decryptString(fs.readFileSync(rememberFile)), 'base64'));
        } catch {
            fs.rmSync(rememberFile, { force: true }); // stale or from another machine/user
        }
    }

    function requireUnlocked() {
        if (!key) throw new Error('The credential vault is locked.');
    }

    return {
        status() {
            tryRememberedKey();
            return {
                exists: exists(),
                unlocked: Boolean(key),
                canRemember: canRemember(),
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
            setRemember(remember);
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
            setRemember(remember);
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
