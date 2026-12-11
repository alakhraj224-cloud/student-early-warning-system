/* Sample records. Shapes mirror the tables a MySQL backend would hold. */
window.SEWS = window.SEWS || {};

SEWS.createSampleData = function () {
  const DAY = 86400000;
  const now = Date.now();
  const ago = (days, hours = 0) => new Date(now - days * DAY - hours * 3600000).toISOString();
  const dateIn = (days) => SEWS.toDateInput(new Date(now + days * DAY));

  const mentors = [
    ['M01', 'Dr. Kavitha Rao', 'CSE', 'Associate Professor'],
    ['M02', 'Prof. Arjun Mehta', 'ECE', 'Assistant Professor'],
    ['M03', 'Dr. Neha Kulkarni', 'IT', 'Associate Professor'],
    ['M04', 'Prof. Suresh Iyer', 'MECH', 'Professor'],
  ].map(([id, name, department, designation]) => ({
    id, name, department, designation, email: `${id.toLowerCase()}@college.example`,
  }));

  // id, name, department, year, section, mentor, attendance, marks, placement (previous then current), backlogs
  const students = [
    ['24CSE041', 'Rahul', 'CSE', 3, 'A', 'M01', 90, 62, 85, 55, 78, 42, 1],
    ['24CSE017', 'Ananya Sharma', 'CSE', 3, 'A', 'M01', 94, 95, 88, 91, 82, 88, 0],
    ['24CSE029', 'Karthik Reddy', 'CSE', 3, 'B', 'M01', 84, 76, 72, 64, 66, 58, 0],
    ['25CSE008', 'Meera Nair', 'CSE', 2, 'A', 'M01', 91, 90, 79, 82, 55, 61, 0],
    ['24CSE052', 'Vikram Singh', 'CSE', 3, 'B', 'M01', 82, 73, 68, 63, 60, 54, 1],
    ['24ECE011', 'Sneha Patil', 'ECE', 3, 'A', 'M02', 88, 86, 74, 76, 70, 72, 0],
    ['24ECE034', 'Imran Khan', 'ECE', 3, 'B', 'M02', 86, 74, 70, 66, 64, 60, 0],
    ['25ECE019', 'Divya Menon', 'ECE', 2, 'A', 'M02', 92, 93, 83, 80, 50, 57, 0],
    ['24ECE046', 'Rohan Das', 'ECE', 3, 'A', 'M02', 79, 58, 61, 44, 52, 30, 2],
    ['24IT005', 'Priya Verma', 'IT', 3, 'A', 'M03', 93, 91, 86, 84, 76, 80, 0],
    ['24IT023', 'Aditya Joshi', 'IT', 3, 'A', 'M03', 87, 83, 77, 62, 73, 69, 0],
    ['25IT014', 'Fatima Begum', 'IT', 2, 'B', 'M03', 89, 90, 75, 78, 48, 56, 0],
    ['24IT038', 'Nikhil Gupta', 'IT', 3, 'B', 'M03', 85, 80, 69, 66, 71, 45, 0],
    ['24MEC009', 'Harsha Vardhan', 'MECH', 3, 'A', 'M04', 83, 85, 66, 70, 58, 63, 0],
    ['24MEC021', 'Pooja Yadav', 'MECH', 3, 'A', 'M04', 90, 84, 73, 71, 62, 60, 0],
    ['25MEC012', 'Manoj Pillai', 'MECH', 2, 'A', 'M04', 81, 82, 64, 47, 45, 44, 1],
  ].map(([id, name, department, year, section, mentorId, ap, ac, mp, mc, pp, pc, backlogs]) => ({
    id, name, department, year, section, mentorId, backlogs,
    email: `${id.toLowerCase()}@college.example`,
    previous: { attendance: ap, marks: mp, placement: pp },
    current: { attendance: ac, marks: mc, placement: pc },
  }));

  let alertNumber = 1001;
  const alerts = [];
  const addAlert = (studentId, previous, current, createdAt, status, history, extra = {}) => {
    const result = SEWS.rules.evaluate(previous, current);
    alerts.push({
      id: `AL-${alertNumber++}`, studentId, previous: { ...previous }, current: { ...current },
      priority: result.priority, reasons: result.signals.map((s) => s.reason),
      status, createdAt, followUpDate: null, resolvedAt: null, history, ...extra,
    });
  };
  const log = (at, by, status, note) => ({ at, by, status, note });
  const detected = (at) => log(at, 'System', 'New', 'Change detected in the latest records.');

  // Earlier cases, already resolved
  [['25CSE008', [88, 80, 57], [72, 78, 55], 40, 22, 'Dr. Kavitha Rao', 'Returned to regular classes after a medical absence.'],
   ['24ECE011', [85, 78, 70], [83, 66, 68], 36, 18, 'Prof. Arjun Mehta', 'Completed tutorial sessions and cleared the retest.'],
   ['24MEC009', [84, 70, 64], [76, 64, 50], 33, 15, 'Prof. Suresh Iyer', 'Attended two training sessions and submitted the resume.']]
    .forEach(([id, p, c, opened, closed, by, note]) => {
      const rec = ([attendance, marks, placement]) => ({ attendance, marks, placement });
      addAlert(id, rec(p), rec(c), ago(opened), 'Resolved',
        [detected(ago(opened)), log(ago(closed), by, 'Resolved', note)], { resolvedAt: ago(closed) });
    });

  // Open cases, created by the same detection rules the app uses
  const openState = {
    '24CSE041': [0, 'New'],
    '24ECE046': [3, 'Follow-up Scheduled', 'Prof. Arjun Mehta', 'Meeting planned with the student.', 1],
    '24IT038': [2, 'Contacted', 'Dr. Neha Kulkarni', 'Sent a message about missed placement training.'],
    '24CSE052': [5, 'Follow-up Scheduled', 'Dr. Kavitha Rao', 'Review attendance after one week.', -1],
    '24ECE034': [4, 'Under Review', 'Prof. Arjun Mehta', 'Checking with the class coordinator.'],
    '24IT023': [2, 'New'],
    '25MEC012': [6, 'Under Review', 'Prof. Suresh Iyer', 'Reviewing the second internal answer sheets.'],
    '24CSE029': [4, 'New'],
    '24MEC021': [1, 'New'],
  };
  students.forEach((s) => {
    const state = openState[s.id];
    if (!state) return;
    const [days, status, by, note, followUp] = state;
    const createdAt = ago(days, 3);
    const history = [detected(createdAt)];
    if (by) history.push(log(ago(Math.max(days - 1, 0), 1), by, status, note));
    addAlert(s.id, s.previous, s.current, createdAt, status, history,
      { followUpDate: followUp === undefined ? null : dateIn(followUp) });
  });
  const alertIdFor = (studentId) => alerts.find((a) => a.studentId === studentId && a.status !== 'Resolved').id;

  const exams = [
    ['CSE', 'Operating Systems', 6, '10:00', 'Block A, Room 204'],
    ['CSE', 'Database Systems', 9, '10:00', 'Block A, Room 204'],
    ['CSE', 'Computer Networks', 13, '14:00', 'Block A, Room 301'],
    ['ECE', 'Signals and Systems', 6, '14:00', 'Block B, Room 110'],
    ['ECE', 'Digital Communication', 10, '10:00', 'Block B, Room 110'],
    ['IT', 'Web Technologies', 7, '10:00', 'Block A, Room 105'],
    ['IT', 'Software Engineering', 11, '14:00', 'Block A, Room 105'],
    ['MECH', 'Thermodynamics', 8, '10:00', 'Block C, Room 012'],
    ['MECH', 'Fluid Mechanics', 12, '10:00', 'Block C, Room 012'],
  ].map(([department, subject, days, time, venue], i) => ({
    id: `EX-${i + 1}`, department, subject, date: dateIn(days), time, venue,
  }));

  return {
    admins: [{ id: 'ADM01', name: 'Dr. Lakshmi Narayan', designation: 'Dean, Student Affairs' }],
    mentors, students, alerts, exams,
    notes: [
      { id: 'NT-1', mentorId: 'M01', studentId: '24CSE052', text: 'Travels two hours each day. Ask whether the early lab slot can be moved.', createdAt: ago(4) },
      { id: 'NT-2', mentorId: 'M02', studentId: '24ECE046', text: 'Seemed hesitant to discuss his marks in class. Meet one to one.', createdAt: ago(2) },
    ],
    contacts: [
      { id: 'CT-1', mentorId: 'M03', studentId: '24IT038', method: 'Portal message', subject: 'Placement training', message: 'You have missed recent training sessions. Please tell me if the timing is a problem.', createdAt: ago(1) },
    ],
    supportRequests: [
      { id: 'SR-1', studentId: '24IT023', category: 'Academic help', message: 'I am finding Software Engineering difficult and would like extra practice before the exam.', preferredTime: 'After 4 pm', status: 'Open', reply: '', createdAt: ago(1, 2) },
      { id: 'SR-2', studentId: '24CSE029', category: 'Placement guidance', message: 'Could someone review my resume before the next drive?', preferredTime: 'Any free period', status: 'In Progress', reply: 'Please bring a printed copy on Thursday.', createdAt: ago(3) },
      { id: 'SR-3', studentId: '25ECE019', category: 'Exam support', message: 'Please share previous question papers for Signals and Systems.', preferredTime: 'Lunch break', status: 'Closed', reply: 'The papers are available in the department library.', createdAt: ago(9) },
    ],
    examSupport: [
      { id: 'ES-1', studentId: '25MEC012', subject: 'Thermodynamics', type: 'Remedial class', date: dateIn(3), status: 'Planned' },
    ],
    completedSuggestions: {},
    notifications: [
      { id: 'N-1', userId: 'M01', title: 'High priority alert: Rahul', text: 'Attendance and marks have fallen sharply.', link: `#/alerts/${alertIdFor('24CSE041')}`, read: false, createdAt: ago(0, 3) },
      { id: 'N-2', userId: 'ADM01', title: 'High priority alert: Rahul', text: 'Attendance and marks have fallen sharply.', link: `#/alerts/${alertIdFor('24CSE041')}`, read: false, createdAt: ago(0, 3) },
      { id: 'N-3', userId: 'ADM01', title: 'New support request', text: 'Aditya Joshi asked for academic help.', link: '#/support', read: false, createdAt: ago(1, 2) },
      { id: 'N-4', userId: 'M03', title: 'New support request', text: 'Aditya Joshi asked for academic help.', link: '#/support', read: false, createdAt: ago(1, 2) },
      { id: 'N-5', userId: '24CSE041', title: 'Attendance below 75%', text: 'Your attendance is now 62%. See your improvement suggestions.', link: '#/suggestions', read: false, createdAt: ago(0, 3) },
      { id: 'N-6', userId: '24CSE041', title: 'Exam timetable published', text: 'Operating Systems is your first exam.', link: '#/exams', read: true, createdAt: ago(2) },
      { id: 'N-7', userId: '24IT038', title: 'Message from Dr. Neha Kulkarni', text: 'You have missed recent training sessions. Please tell me if the timing is a problem.', link: '#/support', read: false, createdAt: ago(1) },
      { id: 'N-8', userId: 'M02', title: 'Follow-up due tomorrow', text: 'Rohan Das has a follow-up scheduled.', link: '#/followups', read: false, createdAt: ago(0, 5) },
    ],
  };
};
