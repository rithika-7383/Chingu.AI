import { useEffect, useState } from "react";
import {
  MapPin,
  Search,
  ExternalLink,
  Navigation,
  Phone,
  Globe,
  Clock,
  Info,
  Loader2,
  BookmarkPlus,
  Building2,
} from "lucide-react";
import { SPECIALTY_OPTIONS } from "../../data/anatomyCatalog";
import { fetchNearbyProviders, createAppointment } from "../../api";

export default function DoctorConnectPanel({
  initialSpecialty = "",
  initialFacilityType = "all",
  onAppointmentSaved,
}) {
  const [locationQuery, setLocationQuery] = useState("Hyderabad");
  const [coords, setCoords] = useState(null);
  const [specialty, setSpecialty] = useState(initialSpecialty || "General Physician");
  const [facilityType, setFacilityType] = useState(initialFacilityType || "all");
  const [radiusKm, setRadiusKm] = useState(6);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [locNotice, setLocNotice] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    if (initialSpecialty) setSpecialty(initialSpecialty);
  }, [initialSpecialty]);

  useEffect(() => {
    if (initialFacilityType) setFacilityType(initialFacilityType);
  }, [initialFacilityType]);

  async function runSearch(overrideCoords = coords, overrideLoc = locationQuery, overrideFacility = facilityType) {
    setLoading(true);
    setError("");
    setSavedNotice("");
    try {
      const params = {
        specialty: overrideFacility === "emergency" ? "" : specialty,
        facility_type: overrideFacility,
        radius_km: radiusKm,
      };
      if (overrideCoords) {
        params.lat = overrideCoords.lat;
        params.lng = overrideCoords.lng;
        if (overrideLoc) params.location = overrideLoc;
      } else {
        params.location = overrideLoc;
      }
      const data = await fetchNearbyProviders(params);
      setResult(data);
    } catch (err) {
      setError(err.message || "Could not search nearby healthcare providers.");
    } finally {
      setLoading(false);
    }
  }

  function handleUseMyLocation() {
    setLocNotice("");
    setError("");
    if (!navigator.geolocation) {
      setLocNotice("Browser geolocation is unavailable. Please type your city or area name.");
      return;
    }
    setLocNotice("Requesting location permission...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(nextCoords);
        setLocNotice(`Location received (${nextCoords.lat.toFixed(4)}, ${nextCoords.lng.toFixed(4)}). Searching live map data...`);
        runSearch(nextCoords, "", facilityType);
      },
      () => {
        setLocNotice("Location permission declined. Enter your city/area manually below.");
      },
      { timeout: 8000 }
    );
  }

  async function handleOpenBooking(provider, targetUrl, statusLabel = "booking_page_opened") {
    window.open(targetUrl, "_blank", "noopener,noreferrer");
    try {
      await createAppointment({
        provider_name: provider.name,
        provider_source: provider.data_source || "OpenStreetMap / External",
        specialty: provider.specialization || specialty,
        facility_name: provider.clinic_or_hospital || provider.name,
        address: provider.address || "",
        booking_url: targetUrl,
        consultation_type: "in_person",
        status: statusLabel,
        notes: "Opened external booking/search page from Smart Doctor Connect.",
      });
      setSavedNotice(`Logged "${provider.name}" in Appointments as "Booking Page Opened" (not confirmed yet).`);
      if (onAppointmentSaved) onAppointmentSaved();
    } catch {
      // Redirect still succeeded even if log failed
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">SMART DOCTOR CONNECT · OPENSTREETMAP &amp; EXTERNAL PLATFORMS</span>
        <h2>Discover Nearby Doctors, Clinics &amp; Hospitals</h2>
        <p>
          Powered by live OpenStreetMap public data and official external search links (Practo, Google Maps). Chingu.AI never fabricates doctor names, ratings, fees, or appointment slots.
        </p>
      </div>

      <div className="provider-search-box">
        <div className="provider-search-row">
          <div className="q-select-group" style={{ flex: 1.5 }}>
            <label htmlFor="doc-loc">City, Area, or PIN Code</label>
            <input
              id="doc-loc"
              value={locationQuery}
              onChange={(e) => {
                setLocationQuery(e.target.value);
                setCoords(null);
              }}
              placeholder="e.g. Hyderabad, Indiranagar Bengaluru, Mumbai..."
            />
          </div>
          <div className="q-select-group" style={{ flex: 1 }}>
            <label htmlFor="doc-spec">Specialty Filter</label>
            <select
              id="doc-spec"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
            >
              {SPECIALTY_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="q-select-group" style={{ maxWidth: "120px" }}>
            <label htmlFor="doc-radius">Radius (km)</label>
            <select
              id="doc-radius"
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
            >
              {[3, 6, 10, 15, 25].map((r) => (
                <option key={r} value={r}>
                  {r} km
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="filter-pills-row">
          {[
            { id: "all", label: "All Facilities" },
            { id: "doctor", label: "Doctors" },
            { id: "clinic", label: "Clinics" },
            { id: "hospital", label: "Hospitals" },
            { id: "emergency", label: "Emergency Facilities" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              className={`btn-pill ${facilityType === f.id ? "active" : ""}`}
              onClick={() => setFacilityType(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="provider-btn-row">
          <button
            type="button"
            className="primary-button"
            onClick={() => runSearch()}
            disabled={loading}
          >
            {loading ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
            {loading ? "Searching OpenStreetMap..." : "Search Nearby Providers"}
          </button>
          <button
            type="button"
            className="btn-outline-mint"
            onClick={handleUseMyLocation}
            disabled={loading}
          >
            <MapPin size={16} /> Use My Current Location
          </button>
        </div>

        {locNotice && <p className="helper-note">{locNotice}</p>}
        {savedNotice && <div className="inline-success">{savedNotice}</div>}
        {error && <div className="inline-error">{error}</div>}
      </div>

      {/* Results Status & Official External Search Links */}
      {result && (
        <div className="provider-results-wrap">
          <div className="status-info-bar">
            <Info size={16} />
            <span>{result.message}</span>
          </div>

          {result.external_search_links?.length > 0 && (
            <div className="external-links-strip">
              <span className="sidebar-label">OFFICIAL EXTERNAL BOOKING &amp; SEARCH PLATFORMS</span>
              <div className="ext-link-grid">
                {result.external_search_links.map((link) => (
                  <a
                    key={link.label}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ext-link-card"
                  >
                    <div>
                      <strong>{link.platform}</strong>
                      <p>{link.label}</p>
                      <small>{link.note}</small>
                    </div>
                    <ExternalLink size={16} />
                  </a>
                ))}
              </div>
            </div>
          )}

          {result.providers?.length > 0 ? (
            <div className="provider-cards-grid">
              {result.providers.map((p) => (
                <article key={p.id} className="provider-card">
                  <div className="provider-card-top">
                    <div>
                      <span className={`facility-badge ${p.facility_type}`}>
                        <Building2 size={12} /> {p.facility_type.toUpperCase()}
                      </span>
                      {p.emergency_available && (
                        <span className="facility-badge emergency">EMERGENCY</span>
                      )}
                      <h3>{p.name}</h3>
                      <p className="provider-spec">{p.specialization}</p>
                    </div>
                    <span className="distance-pill">{p.distance_km} km</span>
                  </div>

                  <p className="provider-addr">
                    <MapPin size={14} /> {p.address}
                  </p>

                  <div className="provider-meta-list">
                    {p.phone && (
                      <a href={`tel:${p.phone}`} className="meta-link">
                        <Phone size={13} /> {p.phone}
                      </a>
                    )}
                    {p.opening_hours && (
                      <span className="meta-item">
                        <Clock size={13} /> {p.opening_hours}
                      </span>
                    )}
                    {p.website && (
                      <a href={p.website} target="_blank" rel="noopener noreferrer" className="meta-link">
                        <Globe size={13} /> Official Website
                      </a>
                    )}
                  </div>

                  <p className="provider-data-note">
                    Fees/ratings/slots: <em>Not available via public map API — confirm on official platform.</em>
                  </p>

                  <div className="provider-card-actions">
                    <button
                      type="button"
                      className="primary-button btn-sm"
                      onClick={() => handleOpenBooking(p, p.booking_url)}
                    >
                      <ExternalLink size={14} /> Book / Check Externally
                    </button>
                    <a
                      href={p.directions_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-outline-mint btn-sm"
                    >
                      <Navigation size={14} /> Directions
                    </a>
                    <button
                      type="button"
                      className="btn-soft-grey btn-sm"
                      onClick={() => handleOpenBooking(p, p.google_maps_search_url, "provider_discovered")}
                      title="Save to Appointments tracker"
                    >
                      <BookmarkPlus size={14} /> Save
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state-box">
              <p>No live map listings matched this search. Use the official Practo or Google Maps links above, or widen the radius.</p>
            </div>
          )}

          {result.attribution && (
            <p className="attribution-footnote">{result.attribution}</p>
          )}
        </div>
      )}
    </div>
  );
}
