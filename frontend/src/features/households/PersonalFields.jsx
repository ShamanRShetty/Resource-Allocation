export default function PersonalFields({ register }) {
  return (
    <>
      {/* ==================== PERSONAL INFORMATION ==================== */}
      <div className="mb-8">
        <h3 className="text-base font-medium text-[var(--ink)] mb-4">Personal information</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
              Full name *
            </label>
            <input
              id="reg-name"
              type="text"
              {...register('name')}
              required
              placeholder="Full name"
              className="input"
            />
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
              Phone number (optional)
            </label>
            <input
              id="reg-phone"
              type="tel"
              {...register('phone')}
              placeholder="Phone number"
              className="input"
            />
          </div>

          <div>
            <label htmlFor="reg-age" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
              Age
            </label>
            <input
              id="reg-age"
              type="number"
              {...register('age')}
              min="0"
              max="120"
              placeholder="Age"
              className="input tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="reg-gender" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
              Gender
            </label>
            <select id="reg-gender" {...register('gender')} className="input">
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </select>
          </div>

          <div>
            <label htmlFor="reg-id-type" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
              ID type
            </label>
            <select id="reg-id-type" {...register('idType')} className="input">
              <option value="aadhaar">Aadhaar Card</option>
              <option value="voter_id">Voter ID</option>
              <option value="ration_card">Ration Card</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="reg-id-number"
              className="block text-sm font-medium text-[var(--ink-subtle)] mb-1"
            >
              ID number
            </label>
            <input
              id="reg-id-number"
              type="text"
              {...register('idNumber')}
              placeholder="ID number"
              className="input tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="reg-family-size"
              className="block text-sm font-medium text-[var(--ink-subtle)] mb-1"
            >
              Family size
            </label>
            <input
              id="reg-family-size"
              type="number"
              {...register('familySize')}
              min="1"
              placeholder="Household members"
              className="input tabular-nums"
            />
          </div>
        </div>
      </div>
    </>
  );
}
