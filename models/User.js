const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    password: {
      type: String,
      required: true,
      select: false
    },
    role: {
      type: String,
      default: 'user'
    },
    profileImage: {
      type: String,
      default: ''
    },
    profileImagePublicId: {
      type: String,
      default: ''
    },
    verificationVideo: {
      publicId: {
        type: String,
        default: undefined
      },
      resourceType: {
        type: String,
        enum: ['video'],
        default: undefined
      },
      deliveryType: {
        type: String,
        enum: ['authenticated'],
        default: undefined
      },
      format: {
        type: String,
        default: undefined
      },
      fileSize: {
        type: Number,
        min: 0,
        default: undefined
      },
      duration: {
        type: Number,
        min: 0,
        max: 60,
        default: undefined
      },
      status: {
        type: String,
        enum: ['not_submitted', 'pending_review', 'approved', 'rejected'],
        default: 'not_submitted'
      },
      uploadedAt: {
        type: Date,
        default: undefined
      }
    },
    balance: {
      type: Number,
      default: 40000,
      min: 0
    },
    isEmailVerified: {
      type: Boolean,
      default: false
    },
    emailOtpHash: {
      type: String,
      select: false
    },
    emailOtpExpires: {
      type: Date,
      select: false
    },
    emailOtpAttempts: {
      type: Number,
      default: 0,
      select: false
    }
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

userSchema.methods.matchPassword = function (password) {
  return bcrypt.compare(password, this.password);
};

module.exports = mongoose.model('User', userSchema);
