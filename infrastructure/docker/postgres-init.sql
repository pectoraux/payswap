-- PaySwap PostgreSQL initialization script
-- Mounted into /docker-entrypoint-initdb.d/ by docker-compose.

CREATE DATABASE payswap;
CREATE USER payswap WITH ENCRYPTED PASSWORD 'payswap';
GRANT ALL PRIVILEGES ON DATABASE payswap TO payswap;

-- Enable required extensions
\c payswap
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
