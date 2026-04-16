const { expect } = require("chai");
const hre = require("hardhat");

describe("FarisAliSupplyChain", function () {
  let supply;
  let manufacturer, distributor, retailer, customer;

  beforeEach(async function () {
    [manufacturer, distributor, retailer, customer] = await hre.ethers.getSigners();
    const Supply = await hre.ethers.getContractFactory("FarisAliSupplyChain");
    supply = await Supply.deploy();
  });

  it("Should register a new product", async function () {
    await supply.connect(manufacturer).registerProduct("1", "Test Product");
    const product = await supply.products("1");
    expect(product.productName).to.equal("Test Product");
    expect(product.currentOwner).to.equal(manufacturer.address);
    expect(product.status).to.equal("Manufactured");
  });

  it("Should transfer ownership from Manufacturer → Distributor → Retailer → Customer", async function () {
    await supply.connect(manufacturer).registerProduct("2", "Test Product 2");

    await supply.connect(manufacturer).transferProduct("2", distributor.address);
    let product = await supply.products("2");
    expect(product.currentOwner).to.equal(distributor.address);
    expect(product.status).to.equal("In Transit");

    await supply.connect(distributor).transferProduct("2", retailer.address);
    product = await supply.products("2");
    expect(product.currentOwner).to.equal(retailer.address);

    await supply.connect(retailer).transferProduct("2", customer.address);
    product = await supply.products("2");
    expect(product.currentOwner).to.equal(customer.address);
    expect(product.status).to.equal("Delivered");
  });

  it("Should track product history", async function () {
    await supply.connect(manufacturer).registerProduct("3", "History Product");
    await supply.connect(manufacturer).transferProduct("3", distributor.address);
    await supply.connect(distributor).transferProduct("3", retailer.address);

    const history = await supply.getProductHistory("3");
    expect(history.length).to.equal(3);
    expect(history[0].owner).to.equal(manufacturer.address);
    expect(history[2].owner).to.equal(retailer.address);
  });
});
