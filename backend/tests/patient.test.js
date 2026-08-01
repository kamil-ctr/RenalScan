require('./setup');
const request = require('supertest');
const app = require('../src/app');

async function registerAndGetToken() {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Patient One',
    email: 'patient.one@example.com',
    password: 'StrongPass123',
  });
  return res.body.token;
}

describe('Patient API', () => {
  test('fetches own profile after registration', async () => {
    const token = await registerAndGetToken();

    const res = await request(app).get('/api/patients/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.patient.user.email).toBe('patient.one@example.com');
    expect(res.body.patient.gender).toBe('prefer_not_to_say');
  });

  test('updates own profile with valid fields', async () => {
    const token = await registerAndGetToken();

    const res = await request(app)
      .put('/api/patients/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ gender: 'female', phone: '5551234567', medicalHistory: 'No prior conditions' });

    expect(res.status).toBe(200);
    expect(res.body.patient.gender).toBe('female');
    expect(res.body.patient.phone).toBe('5551234567');
  });

  test('rejects an invalid gender value', async () => {
    const token = await registerAndGetToken();

    const res = await request(app)
      .put('/api/patients/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ gender: 'not-a-real-option' });

    expect(res.status).toBe(400);
  });

  test('rejects unauthenticated profile access', async () => {
    const res = await request(app).get('/api/patients/me');
    expect(res.status).toBe(401);
  });
});
