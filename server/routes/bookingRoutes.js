const express = require('express');
const ctrl = require('../controllers/bookingController');
const { validateBody } = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

router.post('/', validateBody(ctrl.schemas.createBookingSchema), ctrl.createBooking);
router.get('/mine', ctrl.getMyBookings);
router.get('/:id', ctrl.getBooking);
router.post('/:id/cancel', ctrl.cancelBooking);
router.get('/:id/invoice', ctrl.getInvoice);

module.exports = router;
