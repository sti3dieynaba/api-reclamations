const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const yaml = require('js-yaml');
const swaggerUi = require('swagger-ui-express');
const routes = require('./routes');
const { introuvable, gestionErreurs } = require('./middlewares/erreurs');

const app = express();
app.use(helmet());
app.use(cors()); // l'application web ou mobile peut être servie depuis une autre origine
app.use(express.json({ limit: '100kb' }));

const openapi = yaml.load(fs.readFileSync(path.join(__dirname, 'docs/openapi.yaml'), 'utf8'));
app.get('/api/docs.json', (req, res) => res.json(openapi));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { swaggerOptions: { persistAuthorization: true } }));

app.use('/api', routes);
app.use(introuvable);
app.use(gestionErreurs);

module.exports = app;
