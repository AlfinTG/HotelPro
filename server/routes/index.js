const express = require('express');
const authRoutes = require('./authRoutes');
const publicRoutes = require('./publicRoutes');
const bookingRoutes = require('./bookingRoutes');
const staffRoutes = require('./staffRoutes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/', publicRoutes);
router.use('/bookings', bookingRoutes);
router.use('/staff', staffRoutes);

module.exports = router;
