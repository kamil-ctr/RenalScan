import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';

export default function Upload() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  function pickFile(selected) {
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setError('');
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragActive(false);
    pickFile(e.dataTransfer.files?.[0]);
  }

  async function handleSubmit() {
    if (!file) return;
    setSubmitting(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('image', file);
      const uploadRes = await client.post('/scans/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const scanId = uploadRes.data.scan._id;

      const predictionRes = await client.post(`/predictions/scan/${scanId}`);
      navigate(`/results/${predictionRes.data.prediction._id}`, {
        state: { prediction: predictionRes.data.prediction, previewUrl },
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong while analyzing the scan.');
      setSubmitting(false);
    }
  }

  return (
    <div className="container">
      <div className="card" style={{ maxWidth: 620, margin: '0 auto' }}>
        <div className="eyebrow">New analysis</div>
        <h1>Upload a CT scan</h1>
        <p className="subtitle">
          Upload an axial kidney CT image (JPEG or PNG) to classify it as Normal, Cyst, Tumor, or Stone.
        </p>

        {error && <div className="error-banner">{error}</div>}

        <div
          className={`dropzone ${dragActive ? 'active' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          {previewUrl ? (
            <img src={previewUrl} alt="Selected CT scan preview" className="preview-image" />
          ) : (
            <>
              <p style={{ margin: '0 0 6px', fontWeight: 600 }}>Drag & drop a CT scan image</p>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                or click to browse (JPEG/PNG, up to 10MB)
              </p>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png"
            hidden
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', marginTop: 24 }}
          disabled={!file || submitting}
          onClick={handleSubmit}
        >
          {submitting && <span className="spinner" />}
          {submitting ? 'Analyzing scan...' : 'Analyze scan'}
        </button>
      </div>
    </div>
  );
}
