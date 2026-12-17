require('dotenv').config();
console.log('Starting server... Node', process.version);
const express = require('express');
const cors = require('cors');
const path = require('path');

// Auto-seed if database is empty
const db = require('./db');
const accountCount = db.prepare('SELECT COUNT(*) as count FROM accounts').get();
if (accountCount.count === 0) {
  console.log('Empty database detected — running seed...');
  require('./seed');
}
try { require('./lib/manufacturerAreas').seedManufacturerAreas(db); } catch (e) { console.error('client areas seed:', e.message); }
try { require('./lib/samplesSeed').seedSampleRoom(db); } catch (e) { console.error('sample room seed:', e.message); }
try { require('./lib/commsSeed').seedComms(db); } catch (e) { console.error('communication hub seed:', e.message); }
try { require('./lib/bizdevSeed').seedBizDev(db); } catch (e) { console.error('business development seed:', e.message); }
try { require('./lib/segmentSeed').seedSegmentAccounts(db, { year: require('./lib/demoYear').YEAR }); } catch (e) { console.error('segment accounts seed:', e.message); }
try { require('./lib/keyAccounts').seedKeyAccounts(db); } catch (e) { console.error('key 50 seed:', e.message); }
Promise.resolve().then(() => require('./lib/newsletterSeed').seedNewsletters(db)).catch(e => console.error('newsletters seed:', e.message))
  .then(() => require('./lib/commsSeed').seedFollowUps(db)).catch(e => console.error('follow-ups seed:', e.message));

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
// Walkthrough uploads carry still frames from the warehouse video.
app.use('/api/samples/walkthroughs', express.json({ limit: '40mb' }));
app.use(express.json());

// Routes
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/today', require('./routes/today'));
app.use('/api/accounts', require('./routes/accounts'));
app.use('/api/contacts', require('./routes/contacts'));
app.use('/api/opportunities', require('./routes/opportunities'));
app.use('/api/activities', require('./routes/activities'));
app.use('/api/products', require('./routes/products'));
app.use('/api/manufacturers', require('./routes/manufacturers'));
app.use('/api/distributors', require('./routes/distributors'));
app.use('/api/campaigns', require('./routes/campaigns'));
app.use('/api/trade-shows', require('./routes/trade-shows'));
app.use('/api/goals', require('./routes/goals'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/users', require('./routes/users'));
app.use('/api/sales-targets', require('./routes/sales-targets'));
app.use('/api/sales-logs',    require('./routes/sales-logs'));
app.use('/api/operator-targets', require('./routes/operator-targets'));
app.use('/api/initiatives', require('./routes/initiatives'));
app.use('/api/distributor-initiatives', require('./routes/distributor-initiatives'));
app.use('/api/email-drafts', require('./routes/email-drafts'));
app.use('/api/team-email',  require('./routes/team-email'));
app.use('/api/client-manager-targets', require('./routes/client-manager-targets'));
app.use('/api/campaign-emails', require('./routes/campaign-emails'));
app.use('/api/ai', require('./routes/ai-parse'));
app.use('/api/inbound-email', require('./routes/inbound-email'));
app.use('/api/inbound-sms', require('./routes/inbound-sms'));
app.use('/api/recaps', require('./routes/recaps'));
app.use('/api/import', require('./routes/import'));
app.use('/api/samples', require('./routes/samples'));
app.use('/api/leads', require('./routes/leads'));
app.use('/api/prospects', require('./routes/prospects'));
app.use('/api/search', require('./routes/search'));
app.use('/api/comms', require('./routes/comms'));
app.use('/api/newsletters', require('./routes/newsletters'));

// A mistyped API path should fail loudly, not get the app's HTML page back.
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Serve avatar images
app.use('/avatars', express.static(path.join(__dirname, 'public', 'avatars')));
// Pictures and GIFs used in client newsletters (linked from sent emails, so keep the path stable).
app.use('/newsletter-assets', express.static(path.join(__dirname, 'public', 'newsletter'), { maxAge: '30d' }));

// Serve static frontend in production
if (process.env.NODE_ENV === 'production') {
  const clientBuild = path.join(__dirname, '..', 'client', 'dist');
  app.use(express.static(clientBuild));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientBuild, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Jack's CRM server running on http://localhost:${PORT}`);
  require('./lib/recapScheduler').startRecapScheduler(db);
  require('./lib/samplePull').startPullScheduler(db);
  require('./lib/inactiveDeals').startInactiveDealSweep(db);
});
