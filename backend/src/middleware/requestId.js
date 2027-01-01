import crypto from 'node:crypto';

export function requestId(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const validIncoming =
    typeof incoming === 'string' && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming) ? incoming : null;
  const id = validIncoming || crypto.randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}
