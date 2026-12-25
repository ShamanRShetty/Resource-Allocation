import { User } from 'lucide-react';
export default function AssessmentDetails({ register }) {
  return (
    <>
      {/* Personal Information */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
          <User className="w-5 h-5 mr-2 text-primary-600" />
          Personal Information
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label">Full Name *</label>
            <input type="text" {...register('name')} className="input" required />
          </div>

          <div>
            <label className="label">Age</label>
            <input type="number" {...register('age')} className="input" min="0" max="150" />
          </div>

          <div>
            <label className="label">Gender</label>
            <select {...register('gender')} className="input">
              <option value="prefer_not_to_say">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="label">National ID</label>
            <input type="text" {...register('nationalId')} className="input" />
          </div>

          <div>
            <label className="label">Phone</label>
            <input type="tel" {...register('phone')} className="input" />
          </div>

          <div>
            <label className="label">Family Size</label>
            <input type="number" {...register('familySize')} className="input" min="1" />
          </div>
        </div>
      </div>
    </>
  );
}
