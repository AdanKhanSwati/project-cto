// Optional local integration test. Requires PostgreSQL 16 tools on PATH and npm package pg.
import assert from 'node:assert/strict';
import pg from 'pg';
import {withPostgres,waitForBlock} from './isolated-postgres.mjs';

await withPostgres(pg.Client,async (a,b,observer)=>{
  await observer.query('CREATE TABLE counters(id int PRIMARY KEY, n int); INSERT INTO counters VALUES (1,0)');
  const increment='UPDATE counters SET n=n+1 WHERE id=1 AND n<1';
  await a.query('BEGIN');
  assert.equal((await a.query(increment)).rowCount,1);
  const pending=b.query(increment).then(r=>r.rowCount,e=>e);
  await waitForBlock(observer,a,b);
  await a.query('COMMIT');
  assert.equal(await pending,0);
  assert.equal((await observer.query('SELECT n FROM counters')).rows[0].n,1);
});
console.log('Observed the second session wait and recheck the counter after commit.');
