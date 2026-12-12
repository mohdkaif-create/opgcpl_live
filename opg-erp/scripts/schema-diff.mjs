// Generates migration SQL from schema.prisma using Prisma's WASM schema engine (native engine download is blocked in this sandbox).
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire(process.argv[2] + '/package.json');
const base = process.argv[2] + '/node_modules/@prisma/schema-engine-wasm/';
const bg = await import(base + 'schema_engine_bg.js');
const wasmBytes = fs.readFileSync(base + 'schema_engine_bg.wasm');
const { instance } = await WebAssembly.instantiate(wasmBytes, { './schema_engine_bg.js': bg });
bg.__wbg_set_wasm(instance.exports); instance.exports.__wbindgen_start?.();
const { SchemaEngine } = bg;
const { PrismaPg } = require('@prisma/adapter-pg');
const schema = fs.readFileSync(process.argv[3], 'utf8').replace(/provider\s*=\s*"postgresql"/, 'provider = "postgresql"\n  url = env("DATABASE_URL")');
const factory = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const { bindMigrationAwareSqlAdapterFactory } = require('@prisma/driver-adapter-utils');
const adapter = bindMigrationAwareSqlAdapterFactory(factory);
const engine = await SchemaEngine.new({ datamodels: [['schema.prisma', schema]] }, (m) => {}, adapter);
const from = process.argv[4] === 'db' ? { tag: 'url', url: process.env.DATABASE_URL } : { tag: 'empty' };
const r = await engine.diff({ from, to: { tag: 'schemaDatamodel', files: [{ path: 'schema.prisma', content: schema }] }, shadowDatabaseUrl: null, script: true, exitCode: null, filters: { externalTables: [], externalEnums: [] } });
process.stdout.write(r.stdout || ''); process.exit(0);
