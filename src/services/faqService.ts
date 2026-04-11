import { collection, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

export interface FAQ {
  id?: string;
  question: string;
  answer: string;
  category: 'Admissions' | 'Fees' | 'Academics' | 'Faculty' | 'Infrastructure' | 'Facilities' | 'General';
  updatedAt: any;
}

export const getFAQs = async (): Promise<FAQ[]> => {
  const path = 'faqs';
  try {
    const querySnapshot = await getDocs(collection(db, path));
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as FAQ));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return [];
  }
};

export const seedFAQs = async () => {
  // Only attempt seeding if an admin is logged in
  const user = auth.currentUser;
  if (!user || user.email !== "visistakoppula@gmail.com") {
    console.log("Skipping FAQ seeding: User is not the designated admin.");
    return;
  }

  const faqs = await getFAQs();
  if (faqs.length > 0) return; // Already seeded

  const path = 'faqs';
  const initialFAQs: Omit<FAQ, 'id' | 'updatedAt'>[] = [
    {
      question: "What is the admission process for VMTW?",
      answer: "Admission to VMTW is primarily through the TS EAMCET entrance exam. Candidates must qualify and participate in the counseling process. For management quota seats, candidates can apply directly at the college office. Visit https://www.vmtw.in/admissions.php for more details.",
      category: "Admissions"
    },
    {
      question: "What are the courses offered at VMTW?",
      answer: "VMTW offers B.Tech programs in Computer Science & Engineering (CSE), Electronics & Communication Engineering (ECE), Information Technology (IT), CSE (Artificial Intelligence & Machine Learning), and CSE (Data Science).",
      category: "Academics"
    },
    {
      question: "What is the fee structure for B.Tech?",
      answer: "The tuition fee is as per the guidelines of the Telangana State Council of Higher Education (TSCHE). Currently, it is approximately ₹65,000 - ₹75,000 per year for convenor quota. For exact details, visit https://www.vmtw.in/fee_structure.php.",
      category: "Fees"
    },
    {
      question: "Does the college provide transport facilities?",
      answer: "Yes, VMTW provides extensive bus connectivity across Hyderabad and Secunderabad for students and faculty. The transport department ensures safe and timely travel.",
      category: "Facilities"
    },
    {
      question: "Tell me about the faculty at VMTW.",
      answer: "VMTW has a highly qualified and experienced faculty, many of whom hold PhDs. They are dedicated to providing quality education and mentoring students for their careers. View the faculty directory at https://www.vmtw.in/faculty.php.",
      category: "Faculty"
    },
    {
      question: "What are the placement opportunities?",
      answer: "VMTW has a dedicated Training and Placement Cell that works with top MNCs like TCS, Infosys, Wipro, Capgemini, and more. We provide rigorous training in soft skills and technical domains to ensure high placement rates.",
      category: "General"
    },
    {
      question: "What infrastructure facilities are available?",
      answer: "The campus features state-of-the-art laboratories, a well-stocked library, digital classrooms, a spacious auditorium, and sports facilities. The entire campus is Wi-Fi enabled.",
      category: "Infrastructure"
    },
    {
      question: "Where is VMTW located?",
      answer: "Vignan's Institute of Management and Technology for Women is located in Kondapur (V), Ghatkesar (M), Medchal-Malkajgiri (D), Telangana - 501301.",
      category: "General"
    }
  ];

  for (const faq of initialFAQs) {
    try {
      await addDoc(collection(db, path), {
        ...faq,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  console.log("FAQs seeded successfully!");
};
