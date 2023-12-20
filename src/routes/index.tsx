import React from 'react';
import {
  BrowserRouter, Route, Routes,
} from 'react-router-dom';
import { Footer, NavBar } from '../components';
import ErrorPage from './ErrorPage';
import Home from './Home';
import { League, LeagueDetails } from './League';
import Register from './Register';
import SignIn from './SignIn';
import { Tournament, TournamentDetails } from './Tournament';
import Profile from './profile';

export default function Root() {
  return (
    <BrowserRouter>
      <div style={{ minHeight: '95vh' }}>
        <NavBar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<SignIn />} />
          <Route path="/register" element={<Register />} />
          <Route path="league" element={<League />} />
          <Route path="league/:leagueId" element={<LeagueDetails />} />
          <Route path="tournament" element={<Tournament />} />
          <Route path="tournament/:tournamentId" element={<TournamentDetails />} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<ErrorPage />} />
        </Routes>
      </div>
      <Footer />
    </BrowserRouter>
  );
}
