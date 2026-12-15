const test = require("node:test");
const assert = require("node:assert");
const { validateNewUser, validateUserUpdate } = require("./userValidators");

test("validateNewUser : compte valide, identifiant nettoyé", () => {
  assert.deepStrictEqual(
    validateNewUser({ username: "  j.dupont ", password: "motdepasse", role: "moderator" }),
    { ok: true, value: { username: "j.dupont", password: "motdepasse", role: "moderator" } },
  );
});

test("validateNewUser : identifiant, mot de passe ou rôle refusés", () => {
  const ok = { username: "operateur1", password: "motdepasse", role: "operator" };
  assert.strictEqual(validateNewUser({ ...ok, username: "ab" }).ok, false);
  assert.strictEqual(validateNewUser({ ...ok, username: "jean dupont" }).ok, false);
  assert.strictEqual(validateNewUser({ ...ok, username: "élodie" }).ok, false);
  assert.strictEqual(validateNewUser({ ...ok, password: "court" }).ok, false);
  assert.strictEqual(validateNewUser({ ...ok, role: "superadmin" }).ok, false);
  assert.strictEqual(validateNewUser(null).ok, false);
});

test("validateUserUpdate : rôle et / ou mot de passe", () => {
  assert.deepStrictEqual(validateUserUpdate({ role: "operator" }), { ok: true, value: { role: "operator" } });
  assert.deepStrictEqual(validateUserUpdate({ password: "nouveaumdp" }), {
    ok: true,
    value: { password: "nouveaumdp" },
  });
  assert.strictEqual(validateUserUpdate({}).ok, false);
  assert.strictEqual(validateUserUpdate({ role: "chef" }).ok, false);
  assert.strictEqual(validateUserUpdate({ password: "1234" }).ok, false);
});
