require('./setup');
const request = require('supertest');
const path = require('path');
const fs = require('fs');
const app = require('../src/app');

const FIXTURE_IMAGE = path.join(__dirname, 'fixtures', 'sample.jpg');

async function registerAndGetToken() {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Scan Tester',
    email: 'scan.tester@example.com',
    password: 'StrongPass123',
  });
  return res.body.token;
}

beforeAll(() => {
  fs.mkdirSync(path.dirname(FIXTURE_IMAGE), { recursive: true });
  // Minimal valid 1x1 JPEG so multer's mimetype/parsing succeeds in tests.
  const tinyJpegBase64 =
    '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=';
  fs.writeFileSync(FIXTURE_IMAGE, Buffer.from(tinyJpegBase64, 'base64'));
});

afterAll(() => {
  fs.rmSync(path.dirname(FIXTURE_IMAGE), { recursive: true, force: true });
});

describe('Scan + Prediction API', () => {
  test('uploads a scan image for the authenticated patient', async () => {
    const token = await registerAndGetToken();

    const res = await request(app)
      .post('/api/scans/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', FIXTURE_IMAGE);

    expect(res.status).toBe(201);
    expect(res.body.scan.filename).toBe('sample.jpg');
    expect(res.body.scan.mimeType).toBe('image/jpeg');
  });

  test('rejects scan upload without a file', async () => {
    const token = await registerAndGetToken();

    const res = await request(app).post('/api/scans/upload').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
  });

  test('returns 502 when the inference service is unreachable', async () => {
    const token = await registerAndGetToken();

    const uploadRes = await request(app)
      .post('/api/scans/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', FIXTURE_IMAGE);
    const scanId = uploadRes.body.scan._id;

    const res = await request(app)
      .post(`/api/predictions/scan/${scanId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(502);
  });

  test('returns an empty prediction history for a new patient', async () => {
    const token = await registerAndGetToken();

    const res = await request(app).get('/api/predictions/history').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.predictions).toEqual([]);
  });
});
