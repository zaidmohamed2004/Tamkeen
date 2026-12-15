// Screen 2. Home feed: posts from my network plus jobs that match me, with a match %.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { newKey } from '../lib/apiClient.js';

export default function Home() {
  const { api, me, go, announce } = useApp();
  const [feed, setFeed] = useState(null);
  const [text, setText] = useState('');
  const load = () => api.get('/feed').then((r) => setFeed(r.data));
  useEffect(() => { load(); }, []);
  async function post(e) {
    e.preventDefault();
    const r = await api.post('/posts', { text }, { idempotencyKey: newKey() });
    if (r.ok) { setText(''); announce('Your post was shared.'); load(); } else announce(r.data?.title);
  }
  if (!feed) return <p>Loading your feed…</p>;
  return (
    <>
      <h1>Welcome, {me.name}</h1>
      <section aria-labelledby="mj">
        <h2 id="mj">Jobs that match you</h2>
        {feed.matchingJobs.map((j) => (
          <div className="card" key={j.id}>
            <strong>{j.title}</strong>, {j.companyName} <span className="badge">{j.match.score}% match</span>
            <div className="muted">{j.match.reasons.join('; ')}</div>
            <button onClick={() => go('job', { id: j.id })}>View job</button>
          </div>
        ))}
      </section>
      <section aria-labelledby="ps">
        <h2 id="ps">Posts</h2>
        <form onSubmit={post} className="card">
          <label htmlFor="newpost">Write a post</label>
          <textarea id="newpost" rows={3} value={text} onChange={(e) => setText(e.target.value)} required />
          <button className="primary">Post</button>
        </form>
        {feed.posts.map((p) => (
          <article className="card" key={p.id}>
            <strong>{p.authorName}</strong> <span className="muted">{p.authorHeadline}</span>
            <p>{p.text}</p>
          </article>
        ))}
      </section>
    </>
  );
}
