import test, { before, after } from 'node:test';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, increment } from 'firebase/firestore';
import { people } from '../config.js';

const [ONE, TWO] = Object.keys(people), item = {kind: 'task', title: 'A task'}, COLS = {plans: {title: 'P'}, items: item, media: {size: 1}, chunks: {data: 'x'}};
let env;
before(async () => {
  env = await initializeTestEnvironment({projectId: 'demo-planner', firestore: {rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080}});
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => { for (const s of ['shared', ONE, TWO]) for (const [k, d] of Object.entries(COLS)) await setDoc(doc(c.firestore(), 'spaces', s, k, 'x'), d); });
});
after(() => env.cleanup());
const as = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const every = async (db, space, check) => { for (const [k, d] of Object.entries(COLS)) {
  await check(getDoc(doc(db, 'spaces', space, k, 'x'))); await check(getDocs(collection(db, 'spaces', space, k)));
  await check(setDoc(doc(db, 'spaces', space, k, 'new'), d)); await check(updateDoc(doc(db, 'spaces', space, k, 'x'), {made: 1})); await check(deleteDoc(doc(db, 'spaces', space, k, 'new'))); } };

test('signed out: everything is refused', async () => { for (const s of ['shared', ONE]) await every(as(null), s, assertFails); });
test('a stranger: everything is refused', async () => { for (const s of ['shared', ONE, 'stranger']) await every(as('stranger'), s, assertFails); });
test('person 1 has shared and their own space, not the other one', async () => { await every(as(ONE), 'shared', assertSucceeds); await every(as(ONE), ONE, assertSucceeds); await every(as(ONE), TWO, assertFails); });
test('person 2 likewise', async () => { await every(as(TWO), 'shared', assertSucceeds); await every(as(TWO), TWO, assertSucceeds); await every(as(TWO), ONE, assertFails); });
test('items need a title and a known kind', async () => {
  const db = as(ONE), at = id => doc(db, 'spaces', 'shared', 'items', id);
  for (const d of [{kind: 'task'}, {kind: 'task', title: ''}, {kind: 'task', title: 5}, {kind: 'task', title: 'x'.repeat(161)}, {kind: 'note', title: 'x'}, {title: 'x'}]) await assertFails(setDoc(at('bad'), d));
  await assertFails(updateDoc(at('x'), {title: ''})); await assertSucceeds(updateDoc(at('x'), {value: increment(5)}));
});
test('other collections are closed', async () => { await assertFails(setDoc(doc(as(ONE), 'spaces', 'shared', 'other', 'x'), {a: 1})); await assertFails(getDoc(doc(as(ONE), 'elsewhere', 'x'))); });
