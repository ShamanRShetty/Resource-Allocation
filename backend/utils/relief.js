const mongoose = require('mongoose');
mongoose.set('transactionAsyncLocalStorage', true);

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

function validCapture(value) {
  return (
    typeof value === 'string' &&
    value.length < 8000000 &&
    /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(value)
  );
}

function point(latitude, longitude) {
  if (latitude == null && longitude == null) return undefined;
  const valid = (n, limit) =>
    ['number', 'string'].includes(typeof n) && String(n).trim() && Math.abs(Number(n)) <= limit;
  if (!valid(latitude, 90) || !valid(longitude, 180)) reject(400, 'Invalid GPS coordinates');
  return { type: 'Point', coordinates: [Number(longitude), Number(latitude)] };
}

// Mongoose propagates this session to inventory, beneficiary, aid and ledger writes.
async function transaction(work) {
  // A reset must roll back its handovers and reports along with the rest of the dataset.
  const session = mongoose.transactionAsyncLocalStorage?.getStore()?.session;
  if (session?.inTransaction()) return work(session);
  for (let attempt = 0; ; attempt++) {
    try {
      return await mongoose.connection.transaction(work);
    } catch (error) {
      // Concurrent ledger appends can choose the same next block.
      if (attempt < 4 && error.code === 11000 && error.keyPattern?.blockNumber) continue;
      if (error.code === 20) reject(503, 'Aid writes require a MongoDB replica set');
      throw error;
    }
  }
}

function endpoint(work, successStatus = 201) {
  return async (req, res) => {
    try {
      const result = await work(req);
      res.status(successStatus).json(result);
    } catch (error) {
      const status =
        error.status ||
        (error.code === 11000 ? 409 : ['ValidationError', 'CastError'].includes(error.name) ? 400 : 500);
      res
        .status(status)
        .json({
          success: false,
          message: error.status
            ? error.message
            : status === 409
              ? 'Record already exists'
              : status === 400
                ? 'Invalid record fields'
                : 'Could not save record'
        });
    }
  };
}

module.exports = { validCapture, reject, point, transaction, endpoint };
