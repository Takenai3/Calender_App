import app from './app';

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`[Backend] Calendar API Server running at http://localhost:${PORT}`);
});
