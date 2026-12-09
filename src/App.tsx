import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Icon } from './components/Icon';
import { Home } from './screens/Home';
import { NewBrew, StartFrom } from './screens/NewBrew';
import { BrewForm } from './screens/BrewForm';
import { BrewDetail, History } from './screens/History';
import { BeanDetail, BeanForm, Beans } from './screens/Beans';
import { BrewerForm, DrinkRecipeForm, GrinderForm, Kit } from './screens/Kit';
import { ProfileEditor } from './screens/ProfileEditor';
import { Settings } from './screens/Settings';
import { CafeDetail, CafeForm, Cafes } from './screens/Cafe';
import { Insights } from './screens/Insights';
import { BeanMap, CountryMap } from './screens/BeanMap';
import { Drinks } from './screens/Drinks';
import { BadgeNotice, Badges } from './screens/Badges';
import { About, AiHelp, Privacy } from './screens/Info';
import { useAutoBackup } from './lib/driveActions';

export const App = () => {
  const { pathname } = useLocation();
  useAutoBackup();
  useEffect(() => {
    // Newer Chrome returns a Promise from scrollTo; don't hand it to React.
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/brew/new" element={<NewBrew />} />
        <Route path="/brew/new/:method" element={<StartFrom />} />
        <Route path="/brew/form" element={<BrewForm />} />
        <Route path="/brews" element={<History />} />
        <Route path="/brews/:id" element={<BrewDetail />} />
        <Route path="/brews/:id/edit" element={<BrewForm />} />
        <Route path="/out/new" element={<CafeForm />} />
        <Route path="/out/:id" element={<CafeDetail />} />
        <Route path="/out/:id/edit" element={<CafeForm />} />
        <Route path="/cafes" element={<Cafes />} />
        <Route path="/insights" element={<Insights />} />
        <Route path="/map" element={<BeanMap />} />
        <Route path="/map/:iso" element={<CountryMap />} />
        <Route path="/badges" element={<Badges />} />
        <Route path="/beans" element={<Beans />} />
        <Route path="/beans/new" element={<BeanForm />} />
        <Route path="/beans/:id" element={<BeanDetail />} />
        <Route path="/beans/:id/edit" element={<BeanForm />} />
        <Route path="/kit" element={<Kit />} />
        <Route path="/kit/brewer/new" element={<BrewerForm />} />
        <Route path="/kit/brewer/:id" element={<BrewerForm />} />
        <Route path="/kit/grinder/new" element={<GrinderForm />} />
        <Route path="/kit/grinder/:id" element={<GrinderForm />} />
        <Route path="/drinks" element={<Drinks />} />
        <Route path="/kit/drink/new" element={<DrinkRecipeForm />} />
        <Route path="/kit/drink/:id" element={<DrinkRecipeForm />} />
        <Route path="/kit/profile/new" element={<ProfileEditor />} />
        <Route path="/kit/profile/:id" element={<ProfileEditor />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/about" element={<About />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/help/ai" element={<AiHelp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BadgeNotice />
      <nav className="nav" aria-label="Main">
        <div className="nav-inner">
          <NavLink to="/" end><Icon name="home" /><span>Home</span></NavLink>
          <NavLink to="/beans"><Icon name="bean" /><span>Beans</span></NavLink>
          <NavLink to="/brew/new" className="brew-tab" aria-label="New brew"><span className="nav-plus"><Icon name="plus" /></span></NavLink>
          <NavLink to="/brews"><Icon name="list" /><span>History</span></NavLink>
          <NavLink to="/kit"><Icon name="kit" /><span>Kit</span></NavLink>
        </div>
      </nav>
    </div>
  );
};
