const app = require('./app');

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`Teach, Don't Tell server listening on http://localhost:${port}`);
});
