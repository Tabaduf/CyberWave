/* ============================================================
   CYBERWAVE // db.js
   Etapa 10: legătura cu MariaDB. Pool-ul ține câteva conexiuni
   deschise și le împrumută pe rând cererilor, în loc să deschidă
   una nouă la fiecare cerere (ar fi lent).
   Datele de conectare vin din backend/.env (vezi .env.example).
   ============================================================ */

import mysql from "mysql2/promise";

export const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "cyberwave",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "cyberwave",
  charset: "utf8mb4",
  waitForConnections: true,
  connectionLimit: 10,
});
