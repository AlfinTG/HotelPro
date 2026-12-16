const express = require('express');
const staff = require('../controllers/staffController');
const inventory = require('../controllers/inventoryController');
const { validateBody, validateQuery } = require('../middleware/validate');
const { authMiddleware, requireStaff, requireHotelAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware, requireStaff);

// Front desk
router.get('/dashboard/today', staff.getToday);
router.get('/bookings', validateQuery(staff.schemas.listQuerySchema), staff.listBookings);
router.post('/bookings', validateBody(staff.schemas.walkInSchema), staff.createWalkIn);
router.get('/bookings/:id', staff.getBookingDetail);
router.post('/bookings/:id/confirm', staff.confirmBooking);
router.post('/bookings/:id/cancel', staff.cancelBooking);
router.post('/bookings/:id/assign-room', staff.assignRoom);
router.post('/bookings/:id/check-in', staff.checkIn);
router.post('/bookings/:id/check-out', staff.checkOut);

// Rooms and housekeeping
router.get('/rooms/board', staff.getRoomBoard);
router.patch('/rooms/:id/housekeeping', validateBody(staff.schemas.housekeepingSchema), staff.updateHousekeeping);
router.patch('/rooms/:id/maintenance', validateBody(staff.schemas.maintenanceSchema), staff.updateMaintenance);

// Guests
router.get('/guests', staff.listGuests);
router.get('/guests/detail', staff.getGuestDetail);

// Room types, rooms, offers, reports
router.get('/room-types', inventory.listRoomTypes);
router.post('/room-types', validateBody(inventory.schemas.roomTypeSchema), inventory.createRoomType);
router.put('/room-types/:id', validateBody(inventory.schemas.updateRoomTypeSchema), inventory.updateRoomType);
router.post('/rooms', validateBody(inventory.schemas.createRoomSchema), inventory.createRoom);
router.put('/rooms/:id', validateBody(inventory.schemas.updateRoomSchema), inventory.updateRoom);
router.get('/offers', inventory.listOffers);
router.post('/offers', validateBody(inventory.schemas.offerSchema), inventory.createOffer);
router.put('/offers/:id', validateBody(inventory.schemas.updateOfferSchema), inventory.updateOffer);
router.get('/reports', inventory.getReports);

// Staff accounts (hotel admin only)
router.get('/users', requireHotelAdmin, staff.listStaff);
router.post('/users', requireHotelAdmin, validateBody(staff.schemas.createStaffSchema), staff.createStaff);
router.put('/users/:id', requireHotelAdmin, validateBody(staff.schemas.updateStaffSchema), staff.updateStaff);

module.exports = router;
