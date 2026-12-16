function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET doit contenir au moins 32 octets.');
  }

  return secret;
}

module.exports = { getJwtSecret };
