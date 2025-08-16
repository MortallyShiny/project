import React, { useState } from "react";

export default function QueryPage({ token, goUpload }) {
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState([]);

  const ask = async () => {
    try {
      const res = await fetch("http://localhost:3000/api/query", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ query })
      });
      const data = await res.json();
      setAnswer(data.answer || data.text || "");
      setSources(data.sources || []);
    } catch (e) {
      alert(String(e));
    }
  };

  return (
    <div>
      <h2>Ask a Question</h2>
      <textarea rows={4} value={query} onChange={e => setQuery(e.target.value)} />
      <div style={{marginTop:8}}>
        <button onClick={ask}>Ask</button>
        <button className="link" onClick={goUpload} style={{marginLeft:8}}>Upload more</button>
      </div>

      {answer && (
        <div className="result">
          <h3>Answer</h3>
          <p>{answer}</p>
        </div>
      )}

      {sources.length > 0 && (
        <div className="result">
          <h3>Sources</h3>
          <ul>
            {sources.map((s,i)=>(
              <li key={i}>{s.source} (chunk {s.chunk}) — {s.text}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
