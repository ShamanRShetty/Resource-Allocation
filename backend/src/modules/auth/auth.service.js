const { policy } = require('./security');
const { verify } = require('./factors');
const validate = require('./auth.validator');
const { findByEmail } = require('./user.repository');
const { AppError } = require('../../shared/errors');
const User = require('./User.model');

exports.signup = async (input) => {
  const { name, email, password, role, phone, organization } = validate.signup(input.body);
  policy(password);
  const existingUser = await findByEmail(email);
  if (existingUser) {
    throw new AppError(400, 'User with this email already exists');
  }

  // Validate role
  const validRoles = input.user?.role === 'admin' ? ['field_worker', 'ngo', 'admin', 'donor'] : ['donor'];
  if (role && !validRoles.includes(role)) {
    throw new AppError(400, `Invalid role. Must be one of: ${validRoles.join(', ')}`);
  }

  // Create user
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password, // Will be hashed by User model pre-save hook
    role: role || 'donor',
    scopedOnly: ['field_worker', 'ngo'].includes(role),
    phone,
    organization
  });

  // Generate JWT token
  const token = user.getSignedJwtToken();

  // Get public profile (without password)
  const userProfile = user.getPublicProfile();

  return {
    success: true,
    message: 'User registered successfully',
    token,
    user: userProfile
  };
};

exports.login = async (input) => {
  const { email, password } = validate.login(input.body);
  const user = await findByEmail(email, { includePassword: true });

  if (
    !user ||
    user.email.endsWith('@roles.example.invalid') ||
    /^(admin|ngo|field|donor)@test\.com$/i.test(user.email)
  ) {
    throw new AppError(401, 'Invalid credentials');
  }

  // Check if account is active
  if (!user.isActive) {
    throw new AppError(403, 'Your account has been deactivated. Please contact support.');
  }

  // Verify password
  const isPasswordMatch = await user.matchPassword(password);

  if (!isPasswordMatch) {
    throw new AppError(401, 'Invalid credentials');
  }

  if (user.factor) await verify(user, input.body.code);
  if (
    !['admin', 'super_admin', 'donor'].includes(user.role) &&
    (await require('../operations/models').models.memberships.exists({ user: user.id }))
  )
    user.scopedOnly = true;
  // Update last login
  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  // Generate JWT token
  const token = user.getSignedJwtToken();

  // Get public profile
  const userProfile = user.getPublicProfile();

  return {
    success: true,
    message: 'Login successful',
    token,
    user: userProfile
  };
};

exports.getMe = async (input) => {
  // input.user is set by auth middleware
  const user = await User.findById(input.user.id).select('+factor');

  if (!user) {
    throw new AppError(404, 'User not found');
  }

  return {
    success: true,
    user: user.getPublicProfile()
  };
};

exports.updateProfile = async (input) => {
  const { name, phone, organization } = input.body;
  if ([name, phone, organization].some((v) => v !== undefined && (typeof v !== 'string' || v.length > 120)))
    throw new AppError(400, 'Invalid profile');
  if (Object.hasOwn(input.body, 'role')) throw new AppError(403, 'Cannot change role');

  // Fields that can be updated
  const updates = {};
  if (name) updates.name = name;
  if (phone !== undefined) updates.phone = phone;
  if (organization !== undefined) updates.organization = organization;

  const user = await User.findByIdAndUpdate(input.user.id, updates, {
    new: true, // Return updated document
    runValidators: true // Run schema validators
  }).select('+factor');

  if (!user) {
    throw new AppError(404, 'User not found');
  }

  return {
    success: true,
    message: 'Profile updated successfully',
    user: user.getPublicProfile()
  };
};

exports.changePassword = async (input) => {
  const { currentPassword, newPassword } = input.body;

  // Validation
  if (!currentPassword || !newPassword) {
    throw new AppError(400, 'Please provide current and new password');
  }

  policy(newPassword);
  if (typeof currentPassword !== 'string' || currentPassword === newPassword) {
    throw new AppError(400, 'Choose a different password');
  }

  // Get user with password
  const user = await User.findById(input.user.id).select('+password');

  // Verify current password
  const isMatch = await user.matchPassword(currentPassword);
  if (!isMatch) {
    throw new AppError(401, 'Current password is incorrect');
  }

  // Update password
  user.$inc('sessionVersion', 1);
  user.password = newPassword; // Will be hashed by pre-save hook
  await user.save();

  return {
    success: true,
    message: 'Password changed successfully'
  };
};

exports.getAllUsers = async (input) => {
  const { role, isActive, search } = input.query;

  // Build query
  const query = {};
  if (role) query.role = role;
  if (isActive !== undefined) query.isActive = isActive === 'true';
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { organization: { $regex: search, $options: 'i' } }
    ];
  }

  const users = await User.find(query).select('-password').sort({ createdAt: -1 });

  return {
    success: true,
    count: users.length,
    users: users.map((u) => u.getPublicProfile())
  };
};

exports.toggleUserActive = async (input) => {
  const user = await User.findById(input.params.id);

  if (!user) {
    throw new AppError(404, 'User not found');
  }

  if (user.id === String(input.user.id)) throw new AppError(403, 'Cannot suspend yourself');
  user.$inc('sessionVersion', 1);
  // Toggle active status
  user.isActive = !user.isActive;
  await user.save();

  return {
    success: true,
    message: `User ${user.isActive ? 'activated' : 'deactivated'} successfully`,
    user: user.getPublicProfile()
  };
};
