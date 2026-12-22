import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api.js';

const budgets = [
  'Below ₹25,000',
  '₹25,000–₹50,000',
  '₹50,000–₹1,00,000',
  'Above ₹1,00,000'
];

export default function EnquiryPage() {
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setNotice(null);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    try {
      const response = await api.post('/api/leads', payload);
      setNotice({ type: 'success', text: response.data.message });
      form.reset();
    } catch (error) {
      const details = error.response?.data?.details;
      setNotice({
        type: 'error',
        text: details?.[0]?.message || error.response?.data?.error || 'We could not submit your enquiry. Please try again.'
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="public-shell">
      <header className="public-nav">
        <Link to="/" className="brand-lockup" aria-label="LeadDesk home">
          <span className="brand-mark">L</span>
          <span>LeadDesk</span>
        </Link>
        <Link className="nav-login" to="/admin/login">Admin login <span aria-hidden="true">↗</span></Link>
      </header>

      <section className="enquiry-layout">
        <div className="enquiry-intro">
          <div className="eyebrow"><span className="eyebrow-dot" /> PROJECT ENQUIRY</div>
          <h1>Let's talk about<br /><span>your next project.</span></h1>
          <p className="intro-copy">Share a few details about what you need. Our team will review your enquiry and get in touch.</p>
          <div className="intro-footnote">
            <span className="intro-line" />
            <span>Your details are used to respond to this enquiry.</span>
          </div>
        </div>

        <section className="form-card" aria-labelledby="form-title">
          <div className="form-card-header">
            <div>
              <p className="section-kicker">GET STARTED</p>
              <h2 id="form-title">Tell us about your project</h2>
            </div>
            <div className="form-step">01 <span>/ 01</span></div>
          </div>

          <form onSubmit={handleSubmit} className="enquiry-form">
            <div className="field-grid">
              <label className="field">
                <span>Full name <b>*</b></span>
                <input name="name" type="text" placeholder="Your name" autoComplete="name" maxLength="100" required />
              </label>
              <label className="field">
                <span>Email address <b>*</b></span>
                <input name="email" type="email" placeholder="you@example.com" autoComplete="email" maxLength="254" required />
              </label>
              <label className="field">
                <span>Phone number <b>*</b></span>
                <input name="phone" type="tel" inputMode="numeric" placeholder="10-digit mobile number" pattern="[6-9][0-9]{9}" minLength="10" maxLength="10" autoComplete="tel-national" title="Enter a valid 10-digit Indian mobile number" required />
              </label>
              <label className="field">
                <span>Company</span>
                <input name="company" type="text" placeholder="Company name" autoComplete="organization" maxLength="120" />
              </label>
              <label className="field field-full">
                <span>Estimated budget <b>*</b></span>
                <select name="budget" defaultValue="" required>
                  <option value="" disabled>Select your budget</option>
                  {budgets.map((budget) => <option key={budget} value={budget}>{budget}</option>)}
                </select>
              </label>
              <label className="field field-full">
                <span>Project details <b>*</b></span>
                <textarea name="message" placeholder="Tell us a little about your requirements..." rows="4" maxLength="3000" required />
              </label>
            </div>

            <div className="honeypot" aria-hidden="true">
              <label>Leave this field empty<input name="website" type="text" tabIndex="-1" autoComplete="off" /></label>
            </div>

            {notice && <div className={`notice ${notice.type}`} role="status">{notice.text}</div>}
            <div className="form-footer">
              <span className="required-note"><b>*</b> Required fields</span>
              <button className="primary-button submit-button" type="submit" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit enquiry'} <span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
        </section>
      </section>
      <footer className="public-footer"><span>LeadDesk</span><span>Enquiry management</span></footer>
    </main>
  );
}
