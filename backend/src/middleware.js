export const run = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

export function ok(res, message, data, meta, code = 200) {
  const payload = { status: 'success', message, data };
  if (meta) payload.meta = meta;
  return res.status(code).json(payload);
}

export function fail(res, code, message, errors) {
  const payload = { status: 'fail', message };
  if (errors) payload.errors = errors;
  return res.status(code).json(payload);
}

export function validate(schema, property = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      return fail(
        res,
        400,
        'Validasi input gagal',
        error.details.map((d) => ({
          field: d.path.join('.'),
          message: d.message,
        })),
      );
    }

    req[property] = value;
    return next();
  };
}

export function notFound(req, res) {
  return fail(res, 404, `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`);
}

export function errors(error, req, res, _next) {
  void _next;
  if (error.name === 'MulterError') {
    const msg = error.code === 'LIMIT_FILE_SIZE'
      ? 'Ukuran file CSV maksimal 5 MB'
      : `Gagal mengunggah file: ${error.message}`;
    return fail(res, 400, msg);
  }
  if (error.statusCode === 400) return fail(res, 400, error.message, error.errors);
  if (error.code === '23505') return fail(res, 409, 'Data dengan ID tersebut sudah terdaftar');
  if (error.code === '23503') return fail(res, 409, 'Data masih digunakan oleh transaksi lain');
  if (error instanceof SyntaxError && 'body' in error) return fail(res, 400, 'Format JSON tidak valid');
  console.error(error);
  return res.status(500).json({ status: 'error', message: 'Terjadi kesalahan internal pada server' });
}
