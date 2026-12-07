/** Database type of a saved connection (older connections may only have the JDBC URL). */
export const dbTypeOf = (connection) => {
    if (connection?.dbType) return connection.dbType;
    const match = /^jdbc:(postgresql|mysql|oracle|clickhouse)/i.exec(connection?.url || '');
    return match ? match[1].toLowerCase() : null;
};
