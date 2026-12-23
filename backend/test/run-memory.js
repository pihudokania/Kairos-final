// Starts the API without a database, so the app can be tried straight away.
process.env.STORE = 'memory';
require('../server');
