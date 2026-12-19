const crypto = require("crypto");

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split("$");
    if (scheme !== "scrypt" || !salt || !hash) return false;
    const test = crypto.scryptSync(String(password), salt, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(test, "hex"));
  } catch (e) {
    return false;
  }
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.adminId) return next();
  /* 303, not a bare 302: a save whose session expired must send the browser to
     the login page with GET, not replay the form as a POST. */
  return res.redirect(303, "/admin/login");
}

module.exports = { hashPassword, verifyPassword, requireAdmin };
