import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import SiteLayout from './components/SiteLayout';
import StaffLayout from './components/StaffLayout';
import { ProtectedRoute, StaffRoute } from './components/RouteGuards';
import { PageLoader } from './components/ui';

// Pages are split into separate chunks so the first load stays small.
const Home = lazy(() => import('./pages/Home'));
const Hotels = lazy(() => import('./pages/Hotels'));
const HotelDetail = lazy(() => import('./pages/HotelDetail'));
const RoomDetail = lazy(() => import('./pages/RoomDetail'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const BookingDetail = lazy(() => import('./pages/BookingDetail'));
const MyBookings = lazy(() => import('./pages/MyBookings'));
const InvoicePage = lazy(() => import('./pages/InvoicePage'));
const Profile = lazy(() => import('./pages/Profile'));
const NotFound = lazy(() => import('./pages/NotFound'));

const FrontDesk = lazy(() => import('./pages/staff/FrontDesk'));
const RoomBoard = lazy(() => import('./pages/staff/RoomBoard'));
const WalkIn = lazy(() => import('./pages/staff/WalkIn'));
const StaffBookings = lazy(() => import('./pages/staff/StaffBookings'));
const Guests = lazy(() => import('./pages/staff/Guests'));
const RoomsRates = lazy(() => import('./pages/staff/RoomsRates'));
const Reports = lazy(() => import('./pages/staff/Reports'));
const StaffUsers = lazy(() => import('./pages/staff/StaffUsers'));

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
      <Suspense fallback={<PageLoader label="Loading…" />}>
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
      </Suspense>
    </>
  );
}
