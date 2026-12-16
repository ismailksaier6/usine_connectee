const test = require("node:test");
const assert = require("node:assert");
const { hashPassword, verifyPassword } = require("../services/authService");
const { requireRole, readSessionCookie, EDITORS } = require("./auth");

test("hashPassword / verifyPassword : bon et mauvais mot de passe", async () => {
  const stored = await hashPassword("motdepasse123");
  assert.match(stored, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.notStrictEqual(stored, await hashPassword("motdepasse123")); // sel différent
  assert.strictEqual(await verifyPassword("motdepasse123", stored), true);
  assert.strictEqual(await verifyPassword("mauvais", stored), false);
  assert.strictEqual(await verifyPassword("motdepasse123", "n'importe quoi"), false);
});

function runRole(role, allowed = ["admin"]) {
  let status = 200;
  let nextCalled = false;
  const res = { status: (s) => ((status = s), res), json: () => res };
  requireRole(...allowed)({ user: role && { role } }, res, () => (nextCalled = true));
  return { status, nextCalled };
}

test("requireRole('admin') : admin passe, operator et anonyme reçoivent 403", () => {
  assert.deepStrictEqual(runRole("admin"), { status: 200, nextCalled: true });
  assert.deepStrictEqual(runRole("operator"), { status: 403, nextCalled: false });
  assert.deepStrictEqual(runRole(null), { status: 403, nextCalled: false });
});

test("requireRole(EDITORS) : admin et moderator passent, operator reçoit 403", () => {
  assert.deepStrictEqual(runRole("admin", EDITORS), { status: 200, nextCalled: true });
  assert.deepStrictEqual(runRole("moderator", EDITORS), { status: 200, nextCalled: true });
  assert.deepStrictEqual(runRole("operator", EDITORS), { status: 403, nextCalled: false });
});

test("requireRole('admin') : un modérateur ne gère pas les utilisateurs", () => {
  assert.deepStrictEqual(runRole("moderator"), { status: 403, nextCalled: false });
});

test("readSessionCookie : trouve le cookie parmi d'autres", () => {
  assert.strictEqual(readSessionCookie({ headers: { cookie: "session=v1; session_v2=abc" } }), "abc");
  assert.strictEqual(readSessionCookie({ headers: { cookie: "mysession_v2=abc" } }), null);
  assert.strictEqual(readSessionCookie({ headers: {} }), null);
});
