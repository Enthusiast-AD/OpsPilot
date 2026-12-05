process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/opspilot_test';
process.env.JWT_SECRET ??= 'unit_test_jwt_secret_minimum_32_characters_long';
