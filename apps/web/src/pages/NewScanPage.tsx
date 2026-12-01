import { useState, type FormEvent } from 'react';
import { ArrowRight, Link2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import { ApiError, submitScan } from '../api';
import { useAuth } from '../auth/AuthContext';

export default function NewScanPage() {
  const [url, setUrl] = useState('');
  const [validationError, setValidationError] = useState('');
  const { token } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (value: string) => submitScan(value, token!),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['scans'] });
      navigate(`/scans/${result.scanId}`);
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setValidationError('');
    const trimmed = url.trim();
    if (!trimmed) {
      setValidationError('Enter an absolute HTTP or HTTPS URL.');
      return;
    }
    if (trimmed.length > 2048) {
      setValidationError('URL exceeds the 2048-character limit.');
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        setValidationError('Only HTTP and HTTPS URLs are supported.');
        return;
      }
      if (parsed.username || parsed.password) {
        setValidationError('URLs containing embedded credentials are not permitted.');
        return;
      }
    } catch {
      setValidationError('Enter a valid absolute HTTP or HTTPS URL.');
      return;
    }
    mutation.mutate(trimmed);
  }

  const mutationMessage =
    mutation.error instanceof ApiError
      ? mutation.error.message
      : 'The scan could not be submitted.';

  return (
    <div className="content-narrow">
      <div className="page-heading">
        <span className="eyebrow">NEW ASSESSMENT</span>
        <h2>Submit URL for analysis</h2>
        <p>The submitted resource is added to the secure static-analysis queue.</p>
      </div>
      <section className="panel submission-panel">
        <div className="submission-icon">
          <Link2 size={24} />
        </div>
        <form onSubmit={handleSubmit}>
          <label htmlFor="scan-url">Absolute URL</label>
          <input
            id="scan-url"
            type="url"
            placeholder="https://example.com/login"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            disabled={mutation.isPending}
            aria-describedby="url-guidance"
          />
          <p id="url-guidance" className="field-help">
            HTTP and HTTPS only. Maximum 2048 characters.
          </p>
          {(validationError || mutation.isError) && (
            <div className="alert error" role="alert">
              {validationError || mutationMessage}
            </div>
          )}
          {mutation.isSuccess && (
            <div className="alert success" role="status">
              Scan submitted successfully.
            </div>
          )}
          <button className="primary-button" type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Submitting…' : 'Submit scan'}
            <ArrowRight size={18} />
          </button>
        </form>
      </section>
    </div>
  );
}
