import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../api/client';

const BADGE_CLASS = {
  Normal: 'badge-normal',
  Cyst: 'badge-cyst',
  Tumor: 'badge-tumor',
  Stone: 'badge-stone',
};

export default function History() {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    client
      .get('/predictions/history')
      .then((res) => setPredictions(res.data.predictions))
      .catch(() => setError('Could not load your prediction history.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="container">
      <div className="card">
        <div className="eyebrow">Your records</div>
        <h1>Prediction history</h1>
        <p className="subtitle">Every CT scan you've analyzed, most recent first.</p>

        {error && <div className="error-banner">{error}</div>}

        {loading ? (
          <div className="spinner-page" />
        ) : predictions.length === 0 ? (
          <div className="empty-state">
            <p>You haven't analyzed any scans yet.</p>
            <Link to="/upload" className="btn btn-primary" style={{ marginTop: 12 }}>
              Upload your first scan
            </Link>
          </div>
        ) : (
          <table className="history-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Filename</th>
                <th>Result</th>
                <th>Confidence</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {predictions.map((p) => (
                <tr key={p._id}>
                  <td>{new Date(p.createdAt).toLocaleString()}</td>
                  <td>{p.scan?.filename || '—'}</td>
                  <td>
                    <span className={`badge ${BADGE_CLASS[p.predictedClass] || 'badge-normal'}`}>
                      {p.predictedClass}
                    </span>
                  </td>
                  <td>{(p.confidence * 100).toFixed(1)}%</td>
                  <td>
                    <Link to={`/results/${p._id}`} state={{ prediction: p }}>
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
