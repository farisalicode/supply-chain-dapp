import { useState, useEffect } from "react";
import { ethers } from "ethers";
import abi from "./frontend-contracts/FarisAliSupplyChain.json";
import contractAddress from "./frontend-contracts/contract-address.json";
import "./App.css";

const AMOY_CHAIN_ID = "0x13882"; // 80002 in hex

function App() {
  const [account, setAccount] = useState(null);
  const [contract, setContract] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [isCorrectNetwork, setIsCorrectNetwork] = useState(false);

  // Form state
  const [productName, setProductName] = useState("");
  const [productDescription, setProductDescription] = useState("");

  const [transferProductId, setTransferProductId] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [transferStatus, setTransferStatus] = useState("InTransit");
  const [transferNote, setTransferNote] = useState("");

  const [queryProductId, setQueryProductId] = useState("");
  const [productDetails, setProductDetails] = useState(null);
  const [productHistory, setProductHistory] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [lastRegisteredId, setLastRegisteredId] = useState(null);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);

  // ============================
  // Helpers
  // ============================

  async function ensureAmoyNetwork(provider) {
    try {
      const net = await provider.send("eth_chainId", []);
      if (net === AMOY_CHAIN_ID) {
        setIsCorrectNetwork(true);
        return true;
      }

      // Try to switch to Amoy
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: AMOY_CHAIN_ID }],
      });
      setIsCorrectNetwork(true);
      return true;
    } catch (switchError) {
      // If the chain has not been added to MetaMask, request to add it
      if (switchError.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: AMOY_CHAIN_ID,
                chainName: "Polygon Amoy Testnet",
                nativeCurrency: {
                  name: "MATIC",
                  symbol: "MATIC",
                  decimals: 18,
                },
                rpcUrls: ["https://rpc-amoy.polygon.technology"],
                blockExplorerUrls: ["https://www.oklink.com/amoy"],
              },
            ],
          });
          setIsCorrectNetwork(true);
          return true;
        } catch (addError) {
          console.error(addError);
          setStatusMessage("Please switch MetaMask to Polygon Amoy network.");
          setIsCorrectNetwork(false);
          return false;
        }
      } else {
        console.error(switchError);
        setStatusMessage("Please switch MetaMask to Polygon Amoy network.");
        setIsCorrectNetwork(false);
        return false;
      }
    }
  }

  // ============================
  // CONNECT WALLET
  // ============================
  async function connectWallet() {
    if (!window.ethereum) {
      alert("MetaMask not found!");
      return;
    }

    try {
      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });

      const provider = new ethers.BrowserProvider(window.ethereum);
      const ok = await ensureAmoyNetwork(provider);
      if (!ok) return;

      const signer = await provider.getSigner();

      const c = new ethers.Contract(
        contractAddress.FarisAliSupplyChain,
        abi,
        signer
      );

      setAccount(accounts[0]);
      setContract(c);
      setStatusMessage("Connected to MetaMask on Polygon Amoy.");

      console.log("Connected:", accounts[0]);
      console.log("Contract:", c);
    } catch (err) {
      console.error(err);
      setStatusMessage("Failed to connect wallet.");
    }
  }

  // ============================
  // Contract actions
  // ============================

  async function handleRegisterProduct(e) {
    e.preventDefault();
    if (!contract) {
      setStatusMessage("Connect wallet first.");
      return;
    }
    if (!productName || !productDescription) {
      setStatusMessage("Please fill in product name and description.");
      return;
    }

    try {
      setStatusMessage("Submitting transaction to register product...");
      setLastRegisteredId(null);
      
      // Get current product count to predict the new ID
      const currentCount = await contract.productCount();
      const newId = Number(currentCount) + 1;
      
      // Show the ID immediately (before waiting for confirmation)
      setLastRegisteredId(newId);
      setStatusMessage(`✅ Product ID: ${newId} - Transaction submitted! Waiting for confirmation...`);

      const tx = await contract.registerProduct(
        productName,
        productDescription
      );
      
      // Wait for transaction to be mined
      await tx.wait();
      setStatusMessage(`✅ Product registered successfully! Product ID: ${newId}`);
      setProductName("");
      setProductDescription("");
      
      // Refresh product list
      await fetchAllProducts();
    } catch (err) {
      console.error(err);
      setStatusMessage("Error registering product. See console for details.");
      setLastRegisteredId(null);
    }
  }

  async function handleTransferProduct(e) {
    e.preventDefault();
    if (!contract) {
      setStatusMessage("Connect wallet first.");
      return;
    }
    if (!transferProductId || !transferTo) {
      setStatusMessage("Please provide product ID and recipient address.");
      return;
    }

    try {
      setStatusMessage("Submitting transfer transaction...");

      // Map human-readable status to enum index
      let statusEnum = 1; // InTransit default
      if (transferStatus === "Manufactured") statusEnum = 0;
      if (transferStatus === "Delivered") statusEnum = 2;

      const tx = await contract.transferProduct(
        Number(transferProductId),
        transferTo,
        statusEnum,
        transferNote || ""
      );
      await tx.wait();
      setStatusMessage("Product transferred successfully.");
      setTransferProductId("");
      setTransferTo("");
      setTransferNote("");
      
      // Refresh product list and current product view
      await fetchAllProducts();
      if (queryProductId && queryProductId === transferProductId) {
        // Refresh the current product view if it's the one we just transferred
        const idNum = Number(queryProductId);
        try {
          const product = await contract.getProduct(idNum);
          const details = {
            id: Number(product[0]),
            name: product[1],
            description: product[2],
            owner: product[3],
            status: Number(product[4]),
            historyCount: Number(product[5]),
          };
          setProductDetails(details);

          const historyItems = [];
          for (let i = 0; i < details.historyCount; i++) {
            const h = await contract.getProductHistoryItem(idNum, i);
            historyItems.push({
              from: h[0],
              to: h[1],
              timestamp: Number(h[2]) * 1000,
              status: Number(h[3]),
              note: h[4],
            });
          }
          setProductHistory(historyItems);
        } catch (err) {
          console.error("Error refreshing product view:", err);
        }
      }
    } catch (err) {
      console.error(err);
      setStatusMessage("Error transferring product. See console for details.");
    }
  }

  async function handleFetchProduct(e) {
    e.preventDefault();
    if (!contract) {
      setStatusMessage("Connect wallet first.");
      return;
    }
    if (!queryProductId) {
      setStatusMessage("Please provide a product ID.");
      return;
    }

    try {
      const idNum = Number(queryProductId);
      const product = await contract.getProduct(idNum);

      // product: [id, name, description, owner, status, historyCount]
      const details = {
        id: Number(product[0]),
        name: product[1],
        description: product[2],
        owner: product[3],
        status: Number(product[4]),
        historyCount: Number(product[5]),
      };
      setProductDetails(details);

      const historyItems = [];
      for (let i = 0; i < details.historyCount; i++) {
        const h = await contract.getProductHistoryItem(idNum, i);
        historyItems.push({
          from: h[0],
          to: h[1],
          timestamp: Number(h[2]) * 1000,
          status: Number(h[3]),
          note: h[4],
        });
      }
      setProductHistory(historyItems);
      setStatusMessage("Product details loaded.");
    } catch (err) {
      console.error(err);
      setStatusMessage("Error fetching product. See console for details.");
    }
  }

  async function fetchAllProducts() {
    if (!contract) return;
    
    try {
      setIsLoadingProducts(true);
      const count = await contract.productCount();
      const countNum = Number(count);
      
      const products = [];
      for (let i = 1; i <= countNum; i++) {
        try {
          const product = await contract.getProduct(i);
          products.push({
            id: Number(product[0]),
            name: product[1],
            description: product[2],
            owner: product[3],
            status: Number(product[4]),
          });
        } catch (err) {
          console.error(`Error fetching product ${i}:`, err);
        }
      }
      
      setAllProducts(products);
    } catch (err) {
      console.error("Error fetching products:", err);
    } finally {
      setIsLoadingProducts(false);
    }
  }

  function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
      setStatusMessage(`Copied to clipboard: ${text}`);
      setTimeout(() => setStatusMessage(""), 2000);
    });
  }

  function renderStatusLabel(statusIndex) {
    if (statusIndex === 0) return "Manufactured";
    if (statusIndex === 1) return "In Transit";
    if (statusIndex === 2) return "Delivered";
    return "Unknown";
  }

  useEffect(() => {
    if (window.ethereum) {
      window.ethereum.on("accountsChanged", () => window.location.reload());
      window.ethereum.on("chainChanged", () => window.location.reload());
    }
  }, []);

  useEffect(() => {
    if (contract) {
      fetchAllProducts();
    }
  }, [contract]);

  return (
    <div className="App">
      <header className="App-header">
        <h1>Faris Ali Supply Chain DApp (Polygon Amoy)</h1>
        <p>Developed by Faris Ali</p>

        <button onClick={connectWallet}>
          {account ? `Connected: ${account}` : "Connect Wallet"}
        </button>
        {!isCorrectNetwork && account && (
          <p style={{ color: "orange" }}>
            Please ensure MetaMask is connected to Polygon Amoy.
          </p>
        )}

        {statusMessage && <p>{statusMessage}</p>}

        {lastRegisteredId && (
          <div
            style={{
              marginTop: "1rem",
              padding: "1rem",
              background: "#2d5016",
              border: "2px solid #4caf50",
              borderRadius: "8px",
              maxWidth: "800px",
            }}
          >
            <h3 style={{ margin: 0, color: "#4caf50" }}>
              ✅ Product Registered! ID: <strong>{lastRegisteredId}</strong>
            </h3>
            <p style={{ margin: "0.5rem 0 0 0", fontSize: "0.9rem" }}>
              Use this ID to transfer or view the product.
            </p>
          </div>
        )}

        <div
          style={{
            marginTop: "2rem",
            display: "grid",
            gap: "1.5rem",
            maxWidth: "800px",
            width: "100%",
          }}
        >
          {/* Address Helper */}
          {account && (
            <section
              style={{
                border: "1px solid #444",
                borderRadius: "8px",
                padding: "1rem",
                background: "#1f2229",
              }}
            >
              <h2>Your Address (Copy for Transfers)</h2>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <code style={{ flex: 1, wordBreak: "break-all" }}>{account}</code>
                <button
                  onClick={() => copyToClipboard(account)}
                  style={{ padding: "0.25rem 0.5rem" }}
                >
                  Copy
                </button>
              </div>
              <p style={{ fontSize: "0.85rem", marginTop: "0.5rem", color: "#aaa" }}>
                Share this address with others so they can transfer products to you.
              </p>
            </section>
          )}

          {/* All Products List */}
          <section
            style={{
              border: "1px solid #444",
              borderRadius: "8px",
              padding: "1rem",
              background: "#1f2229",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2>All Registered Products</h2>
              <button
                onClick={fetchAllProducts}
                disabled={!contract || isLoadingProducts}
                style={{ padding: "0.5rem 1rem" }}
              >
                {isLoadingProducts ? "Loading..." : "Refresh"}
              </button>
            </div>
            {allProducts.length === 0 ? (
              <p>No products registered yet.</p>
            ) : (
              <div style={{ marginTop: "1rem" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #444" }}>
                      <th style={{ textAlign: "left", padding: "0.5rem" }}>ID</th>
                      <th style={{ textAlign: "left", padding: "0.5rem" }}>Name</th>
                      <th style={{ textAlign: "left", padding: "0.5rem" }}>Owner</th>
                      <th style={{ textAlign: "left", padding: "0.5rem" }}>Status</th>
                      <th style={{ textAlign: "left", padding: "0.5rem" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allProducts.map((p) => (
                      <tr key={p.id} style={{ borderBottom: "1px solid #333" }}>
                        <td style={{ padding: "0.5rem" }}>{p.id}</td>
                        <td style={{ padding: "0.5rem" }}>{p.name}</td>
                        <td style={{ padding: "0.5rem", fontSize: "0.8rem", wordBreak: "break-all" }}>
                          {p.owner}
                        </td>
                        <td style={{ padding: "0.5rem" }}>{renderStatusLabel(p.status)}</td>
                        <td style={{ padding: "0.5rem" }}>
                          <button
                            onClick={() => {
                              setQueryProductId(p.id.toString());
                              handleFetchProduct({ preventDefault: () => {} });
                            }}
                            style={{ padding: "0.25rem 0.5rem", fontSize: "0.8rem" }}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {/* Register product */}
          <section
            style={{
              border: "1px solid #444",
              borderRadius: "8px",
              padding: "1rem",
              background: "#1f2229",
            }}
          >
            <h2>Register Product (Manufacturer)</h2>
            <form onSubmit={handleRegisterProduct}>
              <div>
                <label>
                  Name:{" "}
                  <input
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                  />
                </label>
              </div>
              <div style={{ marginTop: "0.5rem" }}>
                <label>
                  Description:{" "}
                  <input
                    value={productDescription}
                    onChange={(e) => setProductDescription(e.target.value)}
                  />
                </label>
              </div>
              <button
                type="submit"
                style={{ marginTop: "0.75rem" }}
                disabled={!account}
              >
                Register
              </button>
            </form>
          </section>

          {/* Transfer product */}
          <section
            style={{
              border: "1px solid #444",
              borderRadius: "8px",
              padding: "1rem",
              background: "#1f2229",
            }}
          >
            <h2>Transfer Product</h2>
            <p style={{ fontSize: "0.9rem" }}>
              Flow: Manufacturer → Distributor → Retailer → Customer
            </p>
            <p style={{ fontSize: "0.85rem", color: "#aaa", marginTop: "0.5rem" }}>
              💡 Tip: Use the "All Registered Products" section above to find product IDs. 
              Use the "Your Address" section to copy addresses for transfers.
            </p>
            <form onSubmit={handleTransferProduct}>
              <div>
                <label>
                  Product ID:{" "}
                  <input
                    value={transferProductId}
                    onChange={(e) => setTransferProductId(e.target.value)}
                    placeholder="e.g., 1"
                  />
                </label>
                {allProducts.length > 0 && (
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        setTransferProductId(e.target.value);
                      }
                    }}
                    style={{ marginLeft: "0.5rem", padding: "0.25rem" }}
                  >
                    <option value="">Select from list...</option>
                    {allProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        ID {p.id}: {p.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div style={{ marginTop: "0.5rem" }}>
                <label>
                  To address:{" "}
                  <input
                    value={transferTo}
                    onChange={(e) => setTransferTo(e.target.value)}
                    style={{ width: "320px" }}
                    placeholder="0x..."
                  />
                </label>
                {account && (
                  <button
                    type="button"
                    onClick={() => setTransferTo(account)}
                    style={{ marginLeft: "0.5rem", padding: "0.25rem 0.5rem", fontSize: "0.8rem" }}
                  >
                    Use My Address
                  </button>
                )}
              </div>
              <div style={{ marginTop: "0.5rem" }}>
                <label>
                  Status:{" "}
                  <select
                    value={transferStatus}
                    onChange={(e) => setTransferStatus(e.target.value)}
                  >
                    <option value="Manufactured">Manufactured</option>
                    <option value="InTransit">In Transit</option>
                    <option value="Delivered">Delivered</option>
                  </select>
                </label>
              </div>
              <div style={{ marginTop: "0.5rem" }}>
                <label>
                  Note:{" "}
                  <input
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                  />
                </label>
              </div>
              <button
                type="submit"
                style={{ marginTop: "0.75rem" }}
                disabled={!account}
              >
                Transfer
              </button>
            </form>
          </section>

          {/* View product */}
          <section
            style={{
              border: "1px solid #444",
              borderRadius: "8px",
              padding: "1rem",
              background: "#1f2229",
            }}
          >
            <h2>View Product & History</h2>
            <form onSubmit={handleFetchProduct}>
              <div>
                <label>
                  Product ID:{" "}
                  <input
                    value={queryProductId}
                    onChange={(e) => setQueryProductId(e.target.value)}
                    placeholder="e.g., 1"
                  />
                </label>
                {allProducts.length > 0 && (
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        setQueryProductId(e.target.value);
                        // Auto-load when selected
                        setTimeout(() => {
                          handleFetchProduct({ preventDefault: () => {} });
                        }, 100);
                      }
                    }}
                    style={{ marginLeft: "0.5rem", padding: "0.25rem" }}
                  >
                    <option value="">Select from list...</option>
                    {allProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        ID {p.id}: {p.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <button
                type="submit"
                style={{ marginTop: "0.75rem" }}
                disabled={!account}
              >
                Load
              </button>
            </form>

            {productDetails && (
              <div style={{ marginTop: "1rem", textAlign: "left" }}>
                <h3>Details</h3>
                <p>ID: {productDetails.id}</p>
                <p>Name: {productDetails.name}</p>
                <p>Description: {productDetails.description}</p>
                <p>Owner: {productDetails.owner}</p>
                <p>Status: {renderStatusLabel(productDetails.status)}</p>

                <h3 style={{ marginTop: "1rem" }}>History</h3>
                {productHistory.length === 0 && <p>No history items.</p>}
                <ul>
                  {productHistory.map((h, idx) => (
                    <li key={idx}>
                      <div>From: {h.from}</div>
                      <div>To: {h.to}</div>
                      <div>
                        Status: {renderStatusLabel(h.status)} | Note: {h.note}
                      </div>
                      <div>
                        Time: {new Date(h.timestamp).toLocaleString()}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </header>
    </div>
  );
}

export default App;
