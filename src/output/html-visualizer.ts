import type { Graph } from '../types/graph.js';
import { formatUsdCompact } from '../utils/conversion.js';

export class HtmlVisualizer {
  generateHtml(graph: Graph): string {
    const nodesJson = JSON.stringify(
      graph.nodes.map((n) => ({
        id: n.address,
        label: n.label || this.shortenAddress(n.address),
        isContract: n.is_contract || false,
        isSeed: n.address.toLowerCase() === graph.metadata.seed_address.toLowerCase(),
      }))
    );

    const edgesJson = JSON.stringify(
      graph.edges.map((e) => ({
        source: e.from,
        target: e.to,
        value: e.usd_value,
        asset: e.asset.symbol,
        txHash: e.tx_hash,
      }))
    );

    const seedAddress = graph.metadata.seed_address;
    const totalInflow = graph.edges
      .filter((e) => e.to.toLowerCase() === seedAddress.toLowerCase())
      .reduce((sum, e) => sum + e.usd_value, 0);
    const totalOutflow = graph.edges
      .filter((e) => e.from.toLowerCase() === seedAddress.toLowerCase())
      .reduce((sum, e) => sum + e.usd_value, 0);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Wallet Trace: ${this.shortenAddress(seedAddress)}</title>
  <script src="https://d3js.org/d3.v7.min.js"></script>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0d1117;
      color: #c9d1d9;
      overflow: hidden;
    }
    #header {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      padding: 16px 24px;
      background: rgba(13, 17, 23, 0.95);
      border-bottom: 1px solid #30363d;
      z-index: 100;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    #header h1 {
      font-size: 18px;
      font-weight: 600;
      color: #58a6ff;
    }
    #header .stats {
      display: flex;
      gap: 24px;
      font-size: 14px;
    }
    #header .stat {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }
    #header .stat-label {
      color: #8b949e;
      font-size: 11px;
      text-transform: uppercase;
    }
    #header .stat-value {
      font-weight: 600;
      color: #c9d1d9;
    }
    #header .stat-value.inflow { color: #3fb950; }
    #header .stat-value.outflow { color: #f85149; }
    #graph {
      width: 100vw;
      height: 100vh;
      padding-top: 70px;
    }
    #tooltip {
      position: absolute;
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 12px;
      font-size: 12px;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.2s;
      max-width: 300px;
      z-index: 200;
    }
    #tooltip.visible { opacity: 1; }
    #tooltip .title {
      font-weight: 600;
      color: #58a6ff;
      margin-bottom: 8px;
      word-break: break-all;
    }
    #tooltip .row {
      display: flex;
      justify-content: space-between;
      margin: 4px 0;
    }
    #tooltip .label { color: #8b949e; }
    #tooltip .value { color: #c9d1d9; font-weight: 500; }
    #legend {
      position: fixed;
      bottom: 20px;
      left: 20px;
      background: rgba(22, 27, 34, 0.95);
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 12px;
      font-size: 12px;
    }
    #legend .item {
      display: flex;
      align-items: center;
      margin: 6px 0;
    }
    #legend .dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      margin-right: 8px;
    }
    #legend .seed { background: #f0883e; }
    #legend .eoa { background: #58a6ff; }
    #legend .contract { background: #a371f7; }
    .node {
      cursor: pointer;
    }
    .node:hover {
      filter: brightness(1.3);
    }
    .link {
      fill: none;
      stroke-opacity: 0.6;
    }
    .link:hover {
      stroke-opacity: 1;
    }
    #controls {
      position: fixed;
      bottom: 20px;
      right: 20px;
      display: flex;
      gap: 8px;
    }
    #controls button {
      background: #21262d;
      border: 1px solid #30363d;
      color: #c9d1d9;
      padding: 8px 16px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 12px;
    }
    #controls button:hover {
      background: #30363d;
    }
  </style>
</head>
<body>
  <div id="header">
    <h1>Wallet Trace: ${this.shortenAddress(seedAddress)}</h1>
    <div class="stats">
      <div class="stat">
        <span class="stat-label">Addresses</span>
        <span class="stat-value">${graph.nodes.length}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Transactions</span>
        <span class="stat-value">${graph.edges.length}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Total Inflow</span>
        <span class="stat-value inflow">${formatUsdCompact(totalInflow)}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Total Outflow</span>
        <span class="stat-value outflow">${formatUsdCompact(totalOutflow)}</span>
      </div>
    </div>
  </div>

  <div id="graph"></div>
  <div id="tooltip"></div>

  <div id="legend">
    <div class="item"><div class="dot seed"></div> Seed Address</div>
    <div class="item"><div class="dot eoa"></div> EOA (Wallet)</div>
    <div class="item"><div class="dot contract"></div> Contract</div>
  </div>

  <div id="controls">
    <button onclick="resetZoom()">Reset Zoom</button>
    <button onclick="centerOnSeed()">Center on Seed</button>
  </div>

  <script>
    const nodes = ${nodesJson};
    const links = ${edgesJson};
    const seedAddress = "${seedAddress.toLowerCase()}";

    const width = window.innerWidth;
    const height = window.innerHeight;

    const svg = d3.select("#graph")
      .append("svg")
      .attr("width", width)
      .attr("height", height);

    const g = svg.append("g");
    const zoom = d3.zoom()
      .scaleExtent([0.1, 4])
      .on("zoom", (event) => g.attr("transform", event.transform));
    svg.call(zoom);

    svg.append("defs").append("marker")
      .attr("id", "arrowhead")
      .attr("viewBox", "-0 -5 10 10")
      .attr("refX", 20)
      .attr("refY", 0)
      .attr("orient", "auto")
      .attr("markerWidth", 6)
      .attr("markerHeight", 6)
      .append("path")
      .attr("d", "M 0,-5 L 10,0 L 0,5")
      .attr("fill", "#30363d");

    const simulation = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id(d => d.id).distance(100))
      .force("charge", d3.forceManyBody().strength(-300))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(30));

    const maxValue = Math.max(...links.map(l => l.value), 1);
    const edgeWidth = (v) => Math.max(1, Math.min(8, (v / maxValue) * 8));

    const link = g.append("g")
      .selectAll("path")
      .data(links)
      .join("path")
      .attr("class", "link")
      .attr("stroke", d => d.source === seedAddress || d.source.id === seedAddress ? "#f85149" : "#3fb950")
      .attr("stroke-width", d => edgeWidth(d.value))
      .attr("marker-end", "url(#arrowhead)")
      .on("mouseover", showEdgeTooltip)
      .on("mouseout", hideTooltip);

    const node = g.append("g")
      .selectAll("circle")
      .data(nodes)
      .join("circle")
      .attr("class", "node")
      .attr("r", d => d.isSeed ? 16 : 10)
      .attr("fill", d => d.isSeed ? "#f0883e" : d.isContract ? "#a371f7" : "#58a6ff")
      .attr("stroke", "#0d1117")
      .attr("stroke-width", 2)
      .on("mouseover", showNodeTooltip)
      .on("mouseout", hideTooltip)
      .on("click", (event, d) => window.open(\`https://etherscan.io/address/\${d.id}\`, "_blank"))
      .call(d3.drag()
        .on("start", dragstarted)
        .on("drag", dragged)
        .on("end", dragended));

    const labels = g.append("g")
      .selectAll("text")
      .data(nodes)
      .join("text")
      .text(d => d.label)
      .attr("font-size", 10)
      .attr("fill", "#8b949e")
      .attr("text-anchor", "middle")
      .attr("dy", 25)
      .style("pointer-events", "none");

    simulation.on("tick", () => {
      link.attr("d", d => {
        const dx = d.target.x - d.source.x;
        const dy = d.target.y - d.source.y;
        return \`M\${d.source.x},\${d.source.y}L\${d.target.x},\${d.target.y}\`;
      });

      node
        .attr("cx", d => d.x)
        .attr("cy", d => d.y);

      labels
        .attr("x", d => d.x)
        .attr("y", d => d.y);
    });

    const tooltip = d3.select("#tooltip");

    function showNodeTooltip(event, d) {
      const inflow = links.filter(l => (l.target.id || l.target) === d.id).reduce((s, l) => s + l.value, 0);
      const outflow = links.filter(l => (l.source.id || l.source) === d.id).reduce((s, l) => s + l.value, 0);
      const hasLabel = d.label !== d.id.slice(0,6) + '...' + d.id.slice(-4);

      tooltip.html(\`
        <div class="title">\${d.id}</div>
        <div class="row"><span class="label">Type</span><span class="value">\${d.isContract ? 'Contract' : 'EOA'}</span></div>
        \${hasLabel ? \`<div class="row"><span class="label">Label</span><span class="value">\${d.label}</span></div>\` : ''}
        <div class="row"><span class="label">Inflow</span><span class="value" style="color:#3fb950">\${formatUsd(inflow)}</span></div>
        <div class="row"><span class="label">Outflow</span><span class="value" style="color:#f85149">\${formatUsd(outflow)}</span></div>
      \`)
        .style("left", (event.pageX + 10) + "px")
        .style("top", (event.pageY - 10) + "px")
        .classed("visible", true);
    }

    function showEdgeTooltip(event, d) {
      tooltip.html(\`
        <div class="title">Transaction</div>
        <div class="row"><span class="label">From</span><span class="value">\${shortAddr(d.source.id || d.source)}</span></div>
        <div class="row"><span class="label">To</span><span class="value">\${shortAddr(d.target.id || d.target)}</span></div>
        <div class="row"><span class="label">Value</span><span class="value">\${formatUsd(d.value)}</span></div>
        <div class="row"><span class="label">Asset</span><span class="value">\${d.asset}</span></div>
        <div class="row"><span class="label">Tx</span><span class="value">\${shortAddr(d.txHash)}</span></div>
      \`)
        .style("left", (event.pageX + 10) + "px")
        .style("top", (event.pageY - 10) + "px")
        .classed("visible", true);
    }

    function hideTooltip() { tooltip.classed("visible", false); }

    function dragstarted(event) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      event.subject.fx = event.subject.x;
      event.subject.fy = event.subject.y;
    }

    function dragged(event) {
      event.subject.fx = event.x;
      event.subject.fy = event.y;
    }

    function dragended(event) {
      if (!event.active) simulation.alphaTarget(0);
      event.subject.fx = null;
      event.subject.fy = null;
    }

    function formatUsd(v) {
      if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
      if (v >= 1e3) return '$' + (v / 1e3).toFixed(2) + 'K';
      return '$' + v.toFixed(2);
    }

    function shortAddr(a) {
      return a ? a.slice(0, 6) + '...' + a.slice(-4) : '';
    }

    function resetZoom() {
      svg.transition().duration(500).call(zoom.transform, d3.zoomIdentity);
    }

    function centerOnSeed() {
      const seed = nodes.find(n => n.isSeed);
      if (seed) {
        svg.transition().duration(500).call(
          zoom.transform,
          d3.zoomIdentity.translate(width/2 - seed.x, height/2 - seed.y)
        );
      }
    }
  </script>
</body>
</html>`;
  }

  private shortenAddress(address: string): string {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }
}
