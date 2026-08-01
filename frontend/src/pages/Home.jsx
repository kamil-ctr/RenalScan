import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Home() {
  const { user } = useAuth();

  return (
    <div className="container">
      <div className="card" style={{ textAlign: 'center', maxWidth: 700, margin: '40px auto' }}>
        <div className="eyebrow">AI-assisted radiology</div>
        <h1 style={{ fontSize: '2rem' }}>Kidney CT Scan Classification</h1>
        <p className="subtitle" style={{ marginTop: 14 }}>
          Upload an axial kidney CT scan and get an instant, model-backed classification across
          four categories: Normal, Cyst, Tumor, and Stone — with per-class confidence scores and a
          history of every scan you've analyzed.
        </p>
        <Link to={user ? '/upload' : '/register'} className="btn btn-primary">
          {user ? 'Upload a scan' : 'Get started'}
        </Link>
      </div>
    </div>
  );
}
