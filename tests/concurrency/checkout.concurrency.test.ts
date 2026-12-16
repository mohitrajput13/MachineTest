import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { User } from "../../src/modules/users/user.model";
import { Product } from "../../src/modules/products/product.model";
import { Order } from "../../src/modules/orders/order.model";
import { IdempotencyRecord } from "../../src/modules/idempotency/idempotency.model";

jest.mock("../../src/config/redis", () => ({
  redis: { get: jest.fn(), set: jest.fn(), del: jest.fn(), keys: jest.fn().mockResolvedValue([]), multi: jest.fn() }
}));
jest.mock("../../src/config/queue", () => ({
  orderQueue: { add: jest.fn().mockResolvedValue({}) }
}));

describe("checkout concurrency", () => {
  let replSet: MongoMemoryReplSet;
  let checkout: typeof import("../../src/modules/orders/order.service").checkout;
  let vendorId: mongoose.Types.ObjectId;
  let customerIds: mongoose.Types.ObjectId[];
  let productId: mongoose.Types.ObjectId;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/test";
    process.env.REDIS_URL = "redis://127.0.0.1:6379";
    process.env.JWT_ACCESS_SECRET = "test-access-secret-that-is-long-enough-32";
    process.env.JWT_REFRESH_SECRET = "test-refresh-secret-that-is-long-enough-32";
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
    ({ checkout } = await import("../../src/modules/orders/order.service"));
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Product.deleteMany({}), Order.deleteMany({}), IdempotencyRecord.deleteMany({})]);
    const vendor = await User.create({ name: "Vendor", email: "vendor@test.local", passwordHash: "not-used", role: "vendor" });
    vendorId = vendor._id as mongoose.Types.ObjectId;
    const customers = await User.insertMany(Array.from({ length: 20 }, (_, i) => ({
      name: `Customer ${i}`, email: `customer${i}@test.local`, passwordHash: "not-used", role: "customer"
    })));
    customerIds = customers.map(user => user._id as mongoose.Types.ObjectId);
    const product = await Product.create({
      title: "Limited Stock", slug: "limited-stock-test", description: "test", basePrice: 100,
      stock: 5, reservedStock: 0, sku: "LIMITED-5", vendorId, tags: [], status: "active"
    });
    productId = product._id as mongoose.Types.ObjectId;
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  });

  it("allows exactly five of twenty concurrent checkouts and never oversells", async () => {
    const results = await Promise.allSettled(customerIds.map((customerId, index) =>
      checkout(String(customerId), `parallel-${index}`, [{ productId: String(productId), quantity: 1 }])
    ));
    const success = results.filter(result => result.status === "fulfilled");
    const failures = results.filter(result => result.status === "rejected") as PromiseRejectedResult[];
    const finalProduct = await Product.findById(productId).lean();
    expect(success).toHaveLength(5);
    expect(failures).toHaveLength(15);
    expect(failures.every(result => result.reason?.statusCode === 409)).toBe(true);
    expect(finalProduct?.stock).toBe(5);
    expect(finalProduct?.reservedStock).toBe(5);
  });

  it("replays a completed idempotency key without reserving stock twice", async () => {
    const customerId = String(customerIds[0]);
    const first = await checkout(customerId, "same-key", [{ productId: String(productId), quantity: 1 }]);
    const second = await checkout(customerId, "same-key", [{ productId: String(productId), quantity: 1 }]);
    expect(String((first as any)._id)).toBe(String((second as any)._id));
    const product = await Product.findById(productId).lean();
    expect(product?.reservedStock).toBe(1);
  });

  it("rejects the same key with a different payload", async () => {
    const customerId = String(customerIds[0]);
    await checkout(customerId, "payload-key", [{ productId: String(productId), quantity: 1 }]);
    await expect(checkout(customerId, "payload-key", [{ productId: String(productId), quantity: 2 }]))
      .rejects.toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_PAYLOAD_MISMATCH" });
  });
});
