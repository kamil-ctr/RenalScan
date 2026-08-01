import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import client from '../api/client';

const CLASS_INFO = {
  Normal: { badge: 'badge-normal', note: 'No cyst, tumor, or stone pattern detected.' },
  Cyst: { badge: 'badge-cyst', note: 'Pattern consistent with a renal cyst.' },
  Tumor: { badge: 'badge-tumor', note: 'Pattern consistent with a renal tumor. Please consult a specialist.' },
  Stone: { badge: 'badge-stone', note: 'Pattern consistent with a kidney stone.' },
};

export default function Results() {
  const { id } = useParams();
  const location = useLocation();
  const [prediction, setPrediction] = useState(location.state?.prediction || null);
  const [loading, setLoading] = useState(!location.state?.prediction);
  const [error, setError] = useState('');

  useEffect(() => {
    if (prediction) return;
    client
      .get(`/predictions/${id}`)
      .then((res) => setPrediction(res.data.prediction))
      .catch(() => setError('Could not load this prediction.'))
      .finally(() => setLoading(false));
  }, [id, prediction]);

  if (loading) return <div className="spinner-page" />;
  if (error) {
    return (
      <div className="container">
        <div className="error-banner">{error}</div>
      </div>
    );
  }
  if (!prediction) return null;

  const info = CLASS_INFO[prediction.predictedClass] || CLASS_INFO.Normal;
  const probEntries = Object.entries(prediction.probabilities || {}).sort((a, b) => b[1] - a[1]);
  const scanUrl = prediction.scan?.storedPath
    ? `${import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || 'http://localhost:5050'}/${prediction.scan.storedPath}`
    : location.state?.previewUrl;

  return (
    <div className="container">
      <div className="grid-2">
        <div className="card">
          <div className="eyebrow">Scan image</div>
          {scanUrl && <img src={scanUrl} alt="Uploaded CT scan" className="preview-image" style={{ width: '100%' }} />}
        </div>

        <div className="card">
          <div className="eyebrow">Prediction result</div>
          <span className={`badge ${info.badge}`}>{prediction.predictedClass}</span>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: 14 }}>{info.note}</p>

          <h3 style={{ marginTop: 28, fontSize: '0.95rem' }}>Confidence: {(prediction.confidence * 100).toFixed(1)}%</h3>
          <div className="confidence-bar-track" style={{ marginBottom: 24 }}>
            <div className="confidence-bar-fill" style={{ width: `${prediction.confidence * 100}%` }} />
          </div>

          <h3 style={{ fontSize: '0.95rem' }}>Class probabilities</h3>
          {probEntries.map(([className, prob]) => (
            <div className="prob-row" key={className}>
              <span className="prob-label">{className}</span>
              <div className="confidence-bar-track">
                <div className="confidence-bar-fill" style={{ width: `${prob * 100}%` }} />
              </div>
              <span className="prob-value">{(prob * 100).toFixed(1)}%</span>
            </div>
          ))}

          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 20 }}>
            Model: {prediction.modelName} &middot; This is a research prototype, not a medical diagnosis.
          </p>

          <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
            <Link to="/upload" className="btn btn-ghost">
              Analyze another scan
            </Link>
            <Link to="/history" className="btn btn-primary">
              View history
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
