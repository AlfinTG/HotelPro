import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import SiteLayout from './components/SiteLayout';
import StaffLayout from './components/StaffLayout';
import { ProtectedRoute, StaffRoute } from './components/RouteGuards';

import Home from './pages/Home';
import Hotels from './pages/Hotels';
import HotelDetail from './pages/HotelDetail';
import RoomDetail from './pages/RoomDetail';
import Checkout from './pages/Checkout';
import Login from './pages/Login';
import Register from './pages/Register';
import BookingDetail from './pages/BookingDetail';
import MyBookings from './pages/MyBookings';
import InvoicePage from './pages/InvoicePage';
import Profile from './pages/Profile';
import NotFound from './pages/NotFound';

import FrontDesk from './pages/staff/FrontDesk';
import RoomBoard from './pages/staff/RoomBoard';
import WalkIn from './pages/staff/WalkIn';
import StaffBookings from './pages/staff/StaffBookings';
import Guests from './pages/staff/Guests';
import RoomsRates from './pages/staff/RoomsRates';
import Reports from './pages/staff/Reports';
import StaffUsers from './pages/staff/StaffUsers';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.querySelector(hash);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<SiteLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/hotels" element={<Hotels />} />
          <Route path="/hotels/:slug" element={<HotelDetail />} />
          <Route path="/rooms/:id" element={<RoomDetail />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/book/:roomTypeId" element={<Checkout />} />
            <Route path="/booking/:id" element={<BookingDetail />} />
            <Route path="/account" element={<Navigate to="/account/bookings" replace />} />
            <Route path="/account/bookings" element={<MyBookings />} />
            <Route path="/account/bookings/:id" element={<BookingDetail />} />
            <Route path="/account/bookings/:id/invoice" element={<InvoicePage />} />
            <Route path="/account/profile" element={<Profile />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Route>

        <Route element={<StaffRoute />}>
          <Route path="/staff" element={<StaffLayout />}>
            <Route index element={<FrontDesk />} />
            <Route path="board" element={<RoomBoard />} />
            <Route path="walk-in" element={<WalkIn />} />
            <Route path="bookings" element={<StaffBookings />} />
            <Route path="guests" element={<Guests />} />
            <Route path="rooms" element={<RoomsRates />} />
            <Route path="reports" element={<Reports />} />
            <Route path="users" element={<StaffUsers />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
}
