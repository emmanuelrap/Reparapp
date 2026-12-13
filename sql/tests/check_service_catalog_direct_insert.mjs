// Isolated PGlite fixture; no Supabase or real identities.
import assert from 'node:assert/strict';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';

const {db, a, b, biz, asActor} = await createCatalogFixture();
try {
  await db.exec('reset role');
  const before = (await db.query('select * from public.service_templates order by id')).rows;
  for (const [role, user] of [['authenticated', a], ['authenticated', b], ['anon', null]]) {
    await asActor(user, role);
    await assert.rejects(
      db.query('insert into public.service_templates (business_id, name, created_by) values ($1, $2, $3)',
        [biz, 'Servicio de prueba', user ?? a]),
      /permission denied for table service_templates/i,
    );
  }
  await db.exec('reset role');
  const after = (await db.query('select * from public.service_templates order by id')).rows;
  assert.deepEqual(after, before);
  console.log('PASS direct service catalog INSERT denied to owner, operator and anon; rows unchanged');
} finally {
  await db.close();
}
