// import mongoose from "mongoose";

// const UserSchema = new mongoose.Schema({
//   username:String,
//   password:String,
// });

// export default mongoose.model("User", UserSchema);










// models/User.js
import mongoose from "mongoose";

const UserSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    orgId: {
      type: String,
      required: true,
      index: true,
    },
  },
  { timestamps: true } // adds createdAt & updatedAt
);

export default mongoose.model("User", UserSchema);
