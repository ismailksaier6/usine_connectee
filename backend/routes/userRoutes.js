const router = require("express").Router();

const { list, create, update, remove } = require("../controllers/userController");

// Monté sous requireRole("admin") dans server.js
router.get("/", list);
router.post("/", create);
router.put("/:id", update);
router.delete("/:id", remove);

module.exports = router;
