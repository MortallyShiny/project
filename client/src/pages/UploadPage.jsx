import React, { useState } from "react";

export default function UploadPage({ token, goQuery }) {
  const [file, setFile] = useState(null);

  const upload = async () => {
    if (!file) return alert("Select a file first");
    const form = new FormData();
    form.append("file", file);

    try {
      const res = await fetch("http://localhost:3000/api/ingest/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form
      });
      // console.log(res.json())
      const data = await res.json();
      if (data.success) {
        alert(`Uploaded ${data.chunks} chunks`);
        goQuery();
      } else {
        alert(data.error || "Upload failed");
      }
    } catch (e) {
      alert(String(e));
    }
  };

  return (
    <div>
      <h2>Upload Document</h2>
      <input type="file" onChange={e => setFile(e.target.files[0])} />
      <div style={{marginTop:8}}>
        <button onClick={upload}>Upload</button>
        <button className="link" onClick={goQuery} style={{marginLeft:8}}>Ask a question instead</button>
      </div>
    </div>
  );
}
