-- ============================================================================
-- InfraTrack - Sample Demonstration Seed Data (Clearly Labeled Demo Records)
-- Default demo password for all sample accounts: InfraTrack@123
-- ============================================================================

USE infratrack_db;

INSERT IGNORE INTO users (id, full_name, email, phone, password_hash, role, department, is_active) VALUES
(1, 'Dr. Rajesh Verma', 'admin@infratrack.gov.in', '+919800000001', '$2b$12$7xW1nloStXUbvInuy64EBOFKgtGigOQTedqkq4zINpZqCb4Jtyq3m', 'Admin', 'Directorate of Infrastructure Monitoring', TRUE),
(2, 'Priya Sharma', 'pm.priya@infratrack.gov.in', '+919800000002', '$2b$12$7xW1nloStXUbvInuy64EBOFKgtGigOQTedqkq4zINpZqCb4Jtyq3m', 'Project Manager', 'State Highway & Bridge Division', TRUE),
(3, 'Arjun Mehta', 'eng.arjun@infratrack.gov.in', '+919800000003', '$2b$12$7xW1nloStXUbvInuy64EBOFKgtGigOQTedqkq4zINpZqCb4Jtyq3m', 'Site Engineer', 'Field Execution Unit - Zone A', TRUE),
(4, 'Sneha Kulkarni', 'eng.sneha@infratrack.gov.in', '+919800000004', '$2b$12$7xW1nloStXUbvInuy64EBOFKgtGigOQTedqkq4zINpZqCb4Jtyq3m', 'Site Engineer', 'Field Execution Unit - Zone B', TRUE),
(5, 'Citizen Demo Viewer', 'viewer@infratrack.gov.in', '+919800000005', '$2b$12$7xW1nloStXUbvInuy64EBOFKgtGigOQTedqkq4zINpZqCb4Jtyq3m', 'Public Viewer', 'Public Transparency Portal', TRUE);

INSERT IGNORE INTO projects (
    id, project_code, name, project_type, location, state, district, contractor_name,
    budget, budget_utilized, start_date, expected_completion_date, actual_completion_date,
    description, status, resource_availability_score, weather_impact_score,
    historical_contractor_delay_days, is_public, created_by
) VALUES
(1, 'INFRA-101', 'Indore-Ujjain 6-Lane Expressway Upgrade', 'Road Construction', 'NH-52 Corridor, Sector 4', 'Madhya Pradesh', 'Indore', 'Apex InfraBuild Ltd.',
 420000000.00, 215000000.00, '2026-01-15', '2027-03-31', NULL,
 '[DEMO] Widening and resurfacing of 42 km arterial corridor with smart drainage culverts and LED lighting.', 'In Progress', 7, 3, 12, TRUE, 1),
(2, 'INFRA-102', 'Narmada River Cable-Stayed Bridge Phase II', 'Bridge Construction', 'Mandleshwar Crossing', 'Madhya Pradesh', 'Khargone', 'Bharat Heavy Structures Corp.',
 680000000.00, 390000000.00, '2025-09-01', '2027-01-15', NULL,
 '[DEMO] Four-lane pre-stressed concrete and cable-stayed bridge across Narmada river.', 'Delayed', 4, 7, 38, TRUE, 1),
(3, 'INFRA-103', 'District General Hospital Trauma & ICU Wing', 'Hospital Construction', 'Civil Lines Medical Campus', 'Maharashtra', 'Pune', 'Sahyadri MedInfra Pvt. Ltd.',
 250000000.00, 238000000.00, '2025-04-10', '2026-11-30', '2026-11-22',
 '[DEMO] 200-bed trauma center, modular OTs, oxygen plant, and emergency ambulance bay.', 'Completed', 9, 1, 0, TRUE, 1),
(4, 'INFRA-104', 'Smart Storm-Water Drainage Network Zone C', 'Drainage Systems', 'East Industrial Belt', 'Gujarat', 'Surat', 'Navnirman Civil Works',
 185000000.00, 72000000.00, '2026-04-01', '2027-06-30', NULL,
 '[DEMO] Underground RCC box-culvert storm drainage and pumping station upgrades.', 'In Progress', 6, 5, 18, TRUE, 1),
(5, 'INFRA-105', 'Regional Polytechnic & Engineering Block', 'Educational Buildings', 'Knowledge Park Phase 1', 'Rajasthan', 'Jaipur', 'Vanguard Builders LLP',
 140000000.00, 52000000.00, '2026-05-15', '2027-08-30', NULL,
 '[DEMO] Academic classrooms, structural labs, library complex, and solar rooftop array.', 'In Progress', 8, 2, 5, TRUE, 1);

INSERT IGNORE INTO project_members (project_id, user_id, assignment_role) VALUES
(1, 2, 'Project Manager'), (1, 3, 'Site Engineer'),
(2, 2, 'Project Manager'), (2, 3, 'Site Engineer'), (2, 4, 'Site Engineer'),
(3, 2, 'Project Manager'), (3, 4, 'Site Engineer'),
(4, 2, 'Project Manager'), (4, 3, 'Site Engineer'),
(5, 2, 'Project Manager'), (5, 4, 'Site Engineer');

INSERT IGNORE INTO activities (
    id, activity_code, project_id, name, description,
    planned_start_date, planned_end_date, actual_start_date, actual_end_date,
    planned_progress, actual_progress, weight, assigned_engineer_id, status, resource_info
) VALUES
(1, 'ACT-101-01', 1, 'Land Clearing & Earthwork Grading', 'Sub-grade preparation along 42 km alignment', '2026-01-15', '2026-05-30', '2026-01-18', '2026-06-05', 100.00, 100.00, 1.00, 3, 'Completed', '6 Excavators, 14 Tippers, 45 Crew'),
(2, 'ACT-101-02', 1, 'Granular Sub-Base & Wet Mix Macadam', 'Compaction and moisture density testing', '2026-06-01', '2026-11-30', '2026-06-08', NULL, 100.00, 78.00, 1.50, 3, 'In Progress', '2 Pavers, 4 Vibratory Rollers, 38 Crew'),
(3, 'ACT-101-03', 1, 'Bituminous Concrete & Median Barriers', 'Final asphalt wearing course and crash barriers', '2026-12-01', '2027-03-31', '2026-12-05', NULL, 12.00, 10.00, 1.50, 3, 'In Progress', 'Hot Mix Plant 120 TPH, 30 Crew'),

(4, 'ACT-102-01', 2, 'Riverbed Piling & Cofferdam Foundation', 'Deep bored cast-in-situ piles for piers P1-P8', '2025-09-01', '2026-03-31', '2025-09-10', '2026-05-12', 100.00, 100.00, 1.50, 3, 'Completed', '3 Hydraulic Piling Rigs, Marine Barge'),
(5, 'ACT-102-02', 2, 'Pylon Tower Concreting & Pier Caps', 'M50 grade concrete lifts up to 48m height', '2026-04-01', '2026-10-30', '2026-05-15', NULL, 100.00, 52.00, 2.00, 3, 'Delayed', '2 Tower Cranes (1 under maintenance), 52 Crew'),
(6, 'ACT-102-03', 2, 'Stay Cable Installation & Deck Segments', 'Precast segmental box girder erection', '2026-10-15', '2027-01-15', NULL, NULL, 65.00, 15.00, 2.00, 4, 'Delayed', 'Segment Launcher pending steel delivery'),

(7, 'ACT-103-01', 3, 'RCC Superstructure & Masonry', 'G+4 hospital building frame and partitions', '2025-04-10', '2026-02-28', '2025-04-12', '2026-02-20', 100.00, 100.00, 1.50, 4, 'Completed', 'Completed and QA signed off'),
(8, 'ACT-103-02', 3, 'MEP, Medical Gas Pipeline & Commissioning', 'HVAC cleanroom, oxygen manifold, fire safety', '2026-03-01', '2026-11-30', '2026-02-25', '2026-11-22', 100.00, 100.00, 1.50, 4, 'Completed', 'Handed over to Health Dept'),

(9, 'ACT-104-01', 4, 'Trench Excavation & Shoring', 'Deep trenching across Zone C industrial roads', '2026-04-01', '2026-10-31', '2026-04-05', NULL, 100.00, 74.00, 1.20, 3, 'In Progress', '4 Backhoes, Dewatering Pumps'),
(10, 'ACT-104-02', 4, 'Precast Box Culvert Laying & Pumping Station', 'Joint sealing and electromechanical pumps', '2026-11-01', '2027-06-30', '2026-11-10', NULL, 20.00, 18.00, 1.50, 3, 'In Progress', '1 Mobile Crane 50T, 28 Crew'),

(11, 'ACT-105-01', 5, 'Foundation & Plinth Beam Construction', 'Isolated footings and tie beams', '2026-05-15', '2026-10-15', '2026-05-16', '2026-10-12', 100.00, 100.00, 1.00, 4, 'Completed', '32 Masons, Batching Plant'),
(12, 'ACT-105-02', 5, 'Academic Block Superstructure', 'Columns, slabs, and lab flooring', '2026-10-16', '2027-08-30', '2026-10-18', NULL, 25.00, 24.00, 1.50, 4, 'In Progress', '40 Crew, 2 Concrete Mixers');

INSERT IGNORE INTO milestones (id, project_id, title, description, target_date, actual_completion_date, completion_percentage, status) VALUES
(1, 1, 'Phase 1 Sub-Grade Clearance', 'Full 42 km earthwork & drainage base complete', '2026-05-30', '2026-06-05', 100.00, 'Completed'),
(2, 1, '25 km Bituminous Carriageway Open', 'First 25 km stretch ready for safety audit', '2027-01-31', NULL, 65.00, 'In Progress'),
(3, 2, 'River Foundation & Pier Substructure', 'All 8 river piers above high-flood level', '2026-03-31', '2026-05-12', 100.00, 'Completed'),
(4, 2, 'Main Pylon Top-Out', 'Both main cable pylons reach 48m elevation', '2026-10-30', NULL, 52.00, 'Delayed'),
(5, 3, 'Hospital Commissioning & Handover', 'Full biomedical & fire NOC obtained', '2026-11-30', '2026-11-22', 100.00, 'Completed'),
(6, 4, 'Trunk Culvert Connectivity', 'Primary 6 km drainage spine connected', '2027-02-28', NULL, 45.00, 'In Progress'),
(7, 5, 'Plinth & Ground Slab Sign-off', 'Structural engineer approval for ground slab', '2026-10-15', '2026-10-12', 100.00, 'Completed');

INSERT IGNORE INTO progress_updates (
    project_id, activity_id, updated_by, previous_progress, new_progress,
    planned_progress_snapshot, remarks, resource_availability_score, weather_impact_score,
    budget_spent_delta, update_date
) VALUES
(1, 2, 3, 55.00, 68.00, 75.00, 'WMM laying completed up to chainage 28 km.', 7, 3, 18000000.00, '2026-10-15'),
(1, 2, 3, 68.00, 78.00, 92.00, 'Chainage 33 km compacted; minor aggregate transit delay.', 7, 3, 15000000.00, '2026-11-20'),
(2, 5, 3, 35.00, 44.00, 72.00, 'Monsoon water level and crane hydraulic fault slowed concrete pours.', 4, 7, 22000000.00, '2026-09-18'),
(2, 5, 3, 44.00, 52.00, 100.00, 'Pier P4 cap cast; awaiting high-tensile strand shipment.', 4, 7, 19000000.00, '2026-11-28'),
(4, 9, 3, 50.00, 74.00, 88.00, 'Dewatering active in Sector 3 trench.', 6, 5, 14000000.00, '2026-11-10'),
(5, 12, 4, 10.00, 24.00, 25.00, 'First floor columns cast on schedule.', 8, 2, 9500000.00, '2026-12-01');
