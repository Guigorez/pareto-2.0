"use client";

import { useState, useRef } from "react";

type Transaction = {
  id: string;
  date: string;
  description: string;
  amount: number;
  category: string;
  name: string;
};

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accountNumber, setAccountNumber] = useState("BOFA - 4425");
  const [startJournalNo, setStartJournalNo] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setFile(e.dataTransfer.files[0]);
    }
  };

  const handleProcess = async () => {
    if (!file) return;
    setIsLoading(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("http://localhost:8001/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setTransactions(data.transactions);
      setAccountNumber(data.account_number);
    } catch (err) {
      alert("Error processing PDF. Make sure the backend is running.");
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const updateTransaction = (id: string, field: keyof Transaction, value: string) => {
    setTransactions((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t))
    );
  };

  const exportCSV = () => {
    // Generate CSV in Quickbooks format
    const headers = [
      "*JournalNo", "*JournalDate", "*AccountName", "*Debits", "*Credits",
      "Description", "Name", "Currency", "Location", "Class"
    ];
    
    let csvContent = headers.join(",") + "\n";
    let currentJournalNo = startJournalNo;

    transactions.forEach((txn) => {
      const absAmount = Math.abs(txn.amount).toFixed(2);
      
      const escapeCsv = (str: string) => `"${str.replace(/"/g, '""')}"`;

      // Linha 1: Banco
      const bankRow = [
        currentJournalNo,
        txn.date,
        escapeCsv(accountNumber),
        txn.amount >= 0 ? absAmount : "", // Debits se deposito, vazio se retirada
        txn.amount < 0 ? absAmount : "",  // Credits se retirada, vazio se deposito
        escapeCsv(txn.description),
        escapeCsv(txn.name),
        "", "", ""
      ];

      // Linha 2: Contrapartida (Categoria)
      const categoryRow = [
        currentJournalNo,
        txn.date,
        escapeCsv(txn.category),
        txn.amount < 0 ? absAmount : "",  // Debits se retirada
        txn.amount >= 0 ? absAmount : "", // Credits se deposito
        escapeCsv(txn.description),
        escapeCsv(txn.name),
        "", "", ""
      ];

      csvContent += bankRow.join(",") + "\n";
      csvContent += categoryRow.join(",") + "\n";
      
      currentJournalNo++;
    });

    // Trigger Download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `journal_entries_${new Date().getTime()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <header style={{ marginBottom: '3rem', textAlign: 'center' }}>
        <h1 style={{ fontSize: '3rem', fontWeight: 800, letterSpacing: '-0.05em', background: 'linear-gradient(to right, #6366f1, #10b981)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          USAfBA
        </h1>
        <p style={{ color: '#94a3b8', fontSize: '1.2rem', marginTop: '0.5rem' }}>Auto-Reconciliation SaaS</p>
      </header>

      {transactions.length === 0 ? (
        <section 
          className="glass-panel" 
          style={{ padding: '4rem 2rem', textAlign: 'center', cursor: 'pointer' }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input 
            type="file" 
            accept="application/pdf" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            style={{ display: 'none' }} 
          />
          <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>📄</div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Upload Bank Statement</h2>
          <p style={{ color: '#94a3b8', marginBottom: '2rem' }}>
            {file ? file.name : "Drag & drop a Bank of America PDF here, or click to browse"}
          </p>
          <button 
            className="btn-primary" 
            onClick={(e) => { e.stopPropagation(); handleProcess(); }}
            disabled={!file || isLoading}
          >
            {isLoading ? "Processing..." : "Extract Transactions"}
          </button>
        </section>
      ) : (
        <section>
          <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', gap: '1.5rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', color: '#94a3b8', marginBottom: '0.5rem' }}>Start Journal No.</label>
                <input 
                  type="number" 
                  value={startJournalNo} 
                  onChange={(e) => setStartJournalNo(Number(e.target.value))}
                  style={{ width: '120px' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', color: '#94a3b8', marginBottom: '0.5rem' }}>Bank Account Name</label>
                <input 
                  type="text" 
                  value={accountNumber} 
                  onChange={(e) => setAccountNumber(e.target.value)}
                  style={{ width: '200px' }}
                />
              </div>
            </div>
            <button className="btn-primary" onClick={exportCSV}>
              Download Quickbooks CSV
            </button>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Category (Editable)</th>
                  <th>Name (Editable)</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((txn) => (
                  <tr key={txn.id}>
                    <td>{txn.date}</td>
                    <td style={{ maxWidth: '300px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={txn.description}>
                      {txn.description}
                    </td>
                    <td className={txn.amount >= 0 ? 'amount-positive' : 'amount-negative'}>
                      {txn.amount >= 0 ? '+' : ''}{txn.amount.toFixed(2)}
                    </td>
                    <td>
                      <input 
                        type="text" 
                        value={txn.category} 
                        onChange={(e) => updateTransaction(txn.id, 'category', e.target.value)}
                        className="editable-input"
                      />
                    </td>
                    <td>
                      <input 
                        type="text" 
                        value={txn.name} 
                        onChange={(e) => updateTransaction(txn.id, 'name', e.target.value)}
                        className="editable-input"
                        placeholder="N/A"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
