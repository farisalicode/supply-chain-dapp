// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/// @title Faris Ali Supply Chain Management on Polygon Amoy
/// @notice Tracks products from Manufacturer → Distributor → Retailer → Customer with full history
contract FarisAliSupplyChain {
    address public owner;
    uint256 public productCount;

    /// @notice Supply chain roles
    enum Role {
        None,
        Manufacturer,
        Distributor,
        Retailer,
        Customer
    }

    /// @notice Product status at each step
    enum Status {
        Manufactured,
        InTransit,
        Delivered
    }

    struct Product {
        uint256 id;
        string name;
        string description;
        address currentOwner;
        Status status;
        uint256 historyCount;
    }

    struct ProductHistoryItem {
        address from;
        address to;
        uint256 timestamp;
        Status status;
        string note;
    }

    /// @notice Address → role mapping
    mapping(address => Role) public roles;

    /// @notice ProductId → Product
    mapping(uint256 => Product) public products;

    /// @notice ProductId → index → history item
    mapping(uint256 => mapping(uint256 => ProductHistoryItem)) public productHistory;

    modifier onlyOwner() {
        require(msg.sender == owner, "Only contract owner");
        _;
    }

    modifier onlyManufacturer() {
        require(roles[msg.sender] == Role.Manufacturer, "Only Manufacturer");
        _;
    }

    modifier onlyCurrentOwner(uint256 _productId) {
        require(products[_productId].currentOwner == msg.sender, "Not product owner");
        _;
    }

    constructor() {
        owner = msg.sender;
        // By default the deployer is the Manufacturer to simplify testing/demo
        roles[msg.sender] = Role.Manufacturer;
    }

    event RoleAssigned(address indexed account, Role role);
    event ProductRegistered(uint256 indexed productId, string name, address owner);
    event ProductTransferred(
        uint256 indexed productId,
        address from,
        address to,
        Status status,
        string note
    );

    // ------------------------------------------------------------------------
    // Role management (managed by contract owner / admin)
    // ------------------------------------------------------------------------

    function setRole(address _account, Role _role) external onlyOwner {
        roles[_account] = _role;
        emit RoleAssigned(_account, _role);
    }

    // ------------------------------------------------------------------------
    // Core product lifecycle
    // ------------------------------------------------------------------------

    /// @notice Manufacturer registers a new product
    function registerProduct(
        string memory _name,
        string memory _description
    ) external onlyManufacturer {
        productCount += 1;

        products[productCount] = Product({
            id: productCount,
            name: _name,
            description: _description,
            currentOwner: msg.sender,
            status: Status.Manufactured,
            historyCount: 0
        });

        // initial history entry
        productHistory[productCount][0] = ProductHistoryItem({
            from: address(0),
            to: msg.sender,
            timestamp: block.timestamp,
            status: Status.Manufactured,
            note: "Registered by Manufacturer"
        });

        products[productCount].historyCount = 1;

        emit ProductRegistered(productCount, _name, msg.sender);
    }

    /// @notice Transfer a product to the next role in the chain
    /// Manufacturer → Distributor → Retailer → Customer
    function transferProduct(
        uint256 _id,
        address _to,
        Status _status,
        string memory _note
    ) external onlyCurrentOwner(_id) {
        require(_id > 0 && _id <= productCount, "Invalid product");
        require(_to != address(0), "Invalid recipient");

        Role fromRole = roles[msg.sender];
        Role toRole = roles[_to];

        // Enforce valid progression through the supply chain
        if (fromRole == Role.Manufacturer) {
            require(toRole == Role.Distributor, "Must go to Distributor");
            require(_status == Status.InTransit, "Status must be InTransit");
        } else if (fromRole == Role.Distributor) {
            require(toRole == Role.Retailer, "Must go to Retailer");
            require(_status == Status.InTransit, "Status must be InTransit");
        } else if (fromRole == Role.Retailer) {
            require(toRole == Role.Customer, "Must go to Customer");
            require(_status == Status.Delivered, "Status must be Delivered");
        } else {
            revert("Sender role cannot transfer");
        }

        uint256 hIndex = products[_id].historyCount;

        productHistory[_id][hIndex] = ProductHistoryItem({
            from: products[_id].currentOwner,
            to: _to,
            timestamp: block.timestamp,
            status: _status,
            note: _note
        });

        products[_id].currentOwner = _to;
        products[_id].status = _status;
        products[_id].historyCount = hIndex + 1;

        emit ProductTransferred(_id, msg.sender, _to, _status, _note);
    }

    // ------------------------------------------------------------------------
    // Read helpers
    // ------------------------------------------------------------------------

    function getProduct(
        uint256 _id
    )
        external
        view
        returns (
            uint256 id,
            string memory name,
            string memory description,
            address currentOwner,
            Status status,
            uint256 historyCount
        )
    {
        Product memory p = products[_id];
        return (p.id, p.name, p.description, p.currentOwner, p.status, p.historyCount);
    }

    function getProductHistoryItem(
        uint256 _productId,
        uint256 _index
    )
        external
        view
        returns (address from, address to, uint256 timestamp, Status status, string memory note)
    {
        ProductHistoryItem memory h = productHistory[_productId][_index];
        return (h.from, h.to, h.timestamp, h.status, h.note);
    }
}
