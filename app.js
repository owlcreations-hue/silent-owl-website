// app.js

// -----------------------------------------------------------------------------
// 1. Firebase Imports and Initialization
// -----------------------------------------------------------------------------

// Core Firebase App module is always required.
import { initializeApp } from 'firebase/app';

// Firebase Authentication modules
import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword, // Added for completeness, though not explicitly requested for signup, good for email/pass login context
    updateProfile // Useful for setting displayName after email/pass signup
} from 'firebase/auth';

// Cloud Firestore modules
import {
    getFirestore,
    collection,
    getDocs,
    doc,
    getDoc,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    increment,
    query,
    orderBy,
    where
} from 'firebase/firestore';

// Your web app's Firebase configuration
// IMPORTANT: Replace with your actual Firebase project configuration in a real application.
// For this example, it's left empty as requested.
const firebaseConfig = {
 apiKey: "AIzaSyBvShBbxr0GwePF6PMq80Skz1WohnqMuvU",
  authDomain: "silent-owl-aa505.firebaseapp.com",
  projectId: "silent-owl-aa505",
  storageBucket: "silent-owl-aa505.firebasestorage.app",
  messagingSenderId: "600654244674",
  appId: "1:600654244674:web:051801888031c960f6b6db"
};

// Initialize Firebase services
const app = initializeApp(firebaseConfig);
const auth = getAuth(app); // Get the Authentication service instance
const db = getFirestore(app); // Get the Firestore service instance

// -----------------------------------------------------------------------------
// 2. UI Element References
// -----------------------------------------------------------------------------

const loginButton = document.getElementById('loginButton');
const logoutButton = document.getElementById('logoutButton');
const storyListElement = document.getElementById('storyList');
const langEnButton = document.getElementById('langEnButton');
const langSiButton = document.getElementById('langSiButton');

// Placeholder for a potential user info display (e.g., "Welcome, [User Name]")
// You might add this to your HTML: <span id="userInfoDisplay"></span>
const userInfoDisplay = document.createElement('span'); // Create it dynamically if not in HTML
userInfoDisplay.id = 'userInfoDisplay';
loginButton.parentNode.insertBefore(userInfoDisplay, loginButton.nextSibling); // Insert next to login button

// -----------------------------------------------------------------------------
// 3. Global State Variables
// -----------------------------------------------------------------------------

let currentUser = null; // Stores the current authenticated user object
let currentLanguage = 'en'; // Tracks the currently selected language ('en' or 'si')

// -----------------------------------------------------------------------------
// 4. Firebase Authentication Functions
// -----------------------------------------------------------------------------

/**
 * Handles user sign-in using Google Provider.
 * Opens a Google pop-up for authentication.
 */
async function signInWithGoogle() {
    const provider = new GoogleAuthProvider();
    try {
        await signInWithPopup(auth, provider);
        console.log('User signed in with Google successfully.');
    } catch (error) {
        console.error('Error during Google sign-in:', error.code, error.message);
        alert(`Failed to sign in with Google: ${error.message}`);
    }
}

/**
 * Handles user sign-in using Email and Password.
 * For simplicity, this example uses browser prompts. In a real app,
 * you would use dedicated input fields and a form.
 */
async function signInWithEmailPassword() {
    const email = prompt('Enter your email:');
    const password = prompt('Enter your password:');

    if (!email || !password) {
        alert('Email and password cannot be empty.');
        return;
    }

    try {
        await signInWithEmailAndPassword(auth, email, password);
        console.log('User signed in with Email/Password successfully.');
    } catch (error) {
        console.error('Error during Email/Password sign-in:', error.code, error.message);
        alert(`Failed to sign in with Email/Password: ${error.message}`);
        // Optionally, offer to create an account if it's 'auth/user-not-found'
        // or 'auth/wrong-password' to guide the user.
    }
}

/**
 * Handles user sign-out.
 */
async function signOutUser() {
    try {
        await signOut(auth);
        console.log('User signed out successfully.');
    } catch (error) {
        console.error('Error during sign-out:', error.code, error.message);
        alert(`Failed to sign out: ${error.message}`);
    }
}

/**
 * Listener for Firebase Authentication state changes.
 * Updates UI and global `currentUser` variable accordingly.
 */
onAuthStateChanged(auth, (user) => {
    if (user) {
        // User is signed in
        currentUser = user;
        console.log(`User logged in: ${currentUser.displayName || currentUser.email} (UID: ${currentUser.uid})`);
        loginButton.style.display = 'none'; // Hide login button
        logoutButton.style.display = 'block'; // Show logout button
        userInfoDisplay.textContent = `Welcome, ${currentUser.displayName || currentUser.email}!`;

        // Check if user exists in 'users' collection, if not, create a basic entry
        checkAndCreateUserInFirestore(user);

    } else {
        // User is signed out
        currentUser = null;
        console.log('No user signed in.');
        loginButton.style.display = 'block'; // Show login button
        logoutButton.style.display = 'none'; // Hide logout button
        userInfoDisplay.textContent = ''; // Clear user info

    }
    // Re-fetch stories to update like/comment interaction states and paid content access
    fetchStories();
});

/**
 * Checks if the authenticated user has an entry in the 'users' Firestore collection.
 * If not, creates a basic user document.
 * This ensures we have a profile for every authenticated user.
 */
async function checkAndCreateUserInFirestore(user) {
    const userDocRef = doc(db, 'users', user.uid);
    try {
        const userDocSnap = await getDoc(userDocRef);
        if (!userDocSnap.exists()) {
            // User document does not exist, create it
            await setDoc(userDocRef, {
                displayName: user.displayName || user.email.split('@')[0], // Use email prefix if no display name
                email: user.email,
                photoURL: user.photoURL || null,
                languagePreference: 'en', // Default language for new users
                createdAt: new Date()
            });
            console.log(`New user document created for ${user.uid}`);
        }
    } catch (error) {
        console.error('Error checking/creating user document:', error);
    }
}


// -----------------------------------------------------------------------------
// 5. Firestore Data Functions
// -----------------------------------------------------------------------------

/**
 * Fetches all stories from Firestore and renders them on the page.
 * Updates based on current language and user login status.
 */
async function fetchStories() {
    storyListElement.innerHTML = '<p class="story-list-placeholder">Loading stories...</p>'; // Show loading state
    try {
        const storiesRef = collection(db, 'stories');
        // Order stories by creation date, newest first
        const q = query(storiesRef, orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            storyListElement.innerHTML = '<p class="story-list-placeholder">No stories available yet.</p>';
            return;
        }

        storyListElement.innerHTML = ''; // Clear loading state and placeholder

        // Process each story document
        for (const docSnapshot of querySnapshot.docs) {
            const story = docSnapshot.data();
            const storyId = docSnapshot.id;

            // Render each story card
            await renderStoryCard(storyId, story);
        }

        // Attach event listeners after all stories are rendered
        attachStoryCardEventListeners();

    } catch (error) {
        console.error('Error fetching stories:', error);
        storyListElement.innerHTML = `<p class="story-list-placeholder error-message">Failed to load stories: ${error.message}</p>`;
    }
}

/**
 * Renders a single story card into the DOM.
 * @param {string} storyId - The ID of the story document.
 * @param {object} story - The story data object.
 */
async function renderStoryCard(storyId, story) {
    const storyCard = document.createElement('div');
    storyCard.className = 'story-card';
    storyCard.id = `story-${storyId}`;

    // Get title and content preview based on current language
    const title = story.title?.[currentLanguage] || story.title?.en || 'Untitled Story';
    let previewContent = story.content?.[currentLanguage] || story.content?.en || 'No content available.';
    previewContent = previewContent.substring(0, 150) + '...'; // Shorten for preview

    let readButtonText = 'Read Story';
    let fullContentDisplay = ''; // Will hold the full story or a "buy" message

    // Check if the current user has liked this story
    let hasLiked = false;
    if (currentUser) {
        const likeDocRef = doc(db, `stories/${storyId}/likes`, currentUser.uid);
        const likeDoc = await getDoc(likeDocRef);
        hasLiked = likeDoc.exists();
    }

    // Handle paid stories logic
    if (story.isPaid && story.price > 0) {
        let userHasPurchased = false;
        if (currentUser) {
            userHasPurchased = await checkIfUserPurchasedStory(currentUser.uid, storyId);
        }

        if (userHasPurchased) {
            readButtonText = 'Read Story';
            // User has purchased, display the full content when "Read" is clicked
            fullContentDisplay = story.content?.[currentLanguage] || story.content?.en || 'Full content not available.';
        } else {
            // User has NOT purchased, show "Buy to read"
            readButtonText = `Buy to Read ($${story.price.toFixed(2)})`;
            fullContentDisplay = `<p class="paid-content-message">This is a paid story. Please purchase to read the full content.</p>`;
        }
    } else {
        // Free story, display full content when "Read" is clicked
        fullContentDisplay = story.content?.[currentLanguage] || story.content?.en || 'Full content not available.';
    }

    storyCard.innerHTML = `
        <h3>${title}</h3>
        <p class="story-preview">${previewContent}</p>
        <span class="story-language-tag">Language: ${currentLanguage === 'en' ? 'English' : 'සිංහල'}</span>
        <p class="story-meta"><small>By ${story.authorName || 'Unknown'} | Likes: <span id="likes-count-${storyId}">${story.likesCount || 0}</span> | Comments: <span id="comments-count-${storyId}">${story.commentsCount || 0}</span></small></p>

        <div class="story-actions">
            <button class="read-story-button" data-story-id="${storyId}" data-full-content="${encodeURIComponent(fullContentDisplay)}"
                    data-is-paid="${story.isPaid}" data-price="${story.price || 0}">
                ${readButtonText}
            </button>
            <button class="like-button ${hasLiked ? 'liked' : ''}" data-story-id="${storyId}" ${!currentUser ? 'disabled' : ''}>
                ${hasLiked ? 'Unlike' : 'Like'}
            </button>
            <button class="comment-toggle-button" data-story-id="${storyId}" ${!currentUser ? 'disabled' : ''}>
                Comments (<span id="btn-comments-count-${storyId}">${story.commentsCount || 0}</span>)
            </button>
        </div>

        <div id="comment-section-${storyId}" class="comment-section" style="display:none;">
            <h4>Add a Comment</h4>
            <textarea id="comment-input-${storyId}" placeholder="Write your comment here..." rows="3"></textarea>
            <button class="submit-comment-button" data-story-id="${storyId}">Submit Comment</button>
            <div class="comments-list" id="comments-list-${storyId}">
                <!-- Comments will be loaded here dynamically -->
                <p>No comments to display yet.</p>
            </div>
        </div>
    `;
    storyListElement.appendChild(storyCard);
}

/**
 * Simulates checking if a user has purchased a paid story.
 * In a real app, this would query the 'userPurchases' collection.
 * @param {string} userId - The ID of the current user.
 * @param {string} storyId - The ID of the story.
 * @returns {Promise<boolean>} True if purchased, false otherwise.
 */
async function checkIfUserPurchasedStory(userId, storyId) {
    if (!userId || !storyId) return false;
    try {
        const purchaseDocRef = doc(db, 'userPurchases', `${userId}_${storyId}`); // Assuming composite ID
        const purchaseDocSnap = await getDoc(purchaseDocRef);
        return purchaseDocSnap.exists();
    } catch (error) {
        console.error('Error checking purchase status:', error);
        return false;
    }
}


/**
 * Toggles the like status for a story by the current user.
 * Updates the 'likes' subcollection and increments/decrements 'likesCount' on the story document.
 * @param {string} storyId - The ID of the story to like/unlike.
 * @param {string} userId - The ID of the user performing the action.
 */
async function toggleLike(storyId, userId) {
    if (!currentUser) {
        alert('Please log in to like stories.');
        return;
    }

    const likeDocRef = doc(db, `stories/${storyId}/likes`, userId);
    const storyDocRef = doc(db, 'stories', storyId);

    try {
        const likeDoc = await getDoc(likeDocRef);
        const likesCountElement = document.getElementById(`likes-count-${storyId}`);
        const likeButton = document.querySelector(`#story-${storyId} .like-button`);

        if (likeDoc.exists()) {
            // User has liked, so remove the like (unlike)
            await deleteDoc(likeDocRef);
            await updateDoc(storyDocRef, {
                likesCount: increment(-1) // Decrement the likes count
            });
            console.log(`User ${userId} unliked story ${storyId}`);
            if (likesCountElement) likesCountElement.innerText = parseInt(likesCountElement.innerText) - 1;
            if (likeButton) {
                likeButton.classList.remove('liked');
                likeButton.innerText = 'Like';
            }
        } else {
            // User has not liked, so add the like
            await setDoc(likeDocRef, {
                userId: userId,
                likedAt: new Date()
            });
            await updateDoc(storyDocRef, {
                likesCount: increment(1) // Increment the likes count
            });
            console.log(`User ${userId} liked story ${storyId}`);
            if (likesCountElement) likesCountElement.innerText = parseInt(likesCountElement.innerText) + 1;
            if (likeButton) {
                likeButton.classList.add('liked');
                likeButton.innerText = 'Unlike';
            }
        }
    } catch (error) {
        console.error('Error toggling like:', error);
        alert('Failed to update like status. Please try again.');
    }
}

/**
 * Adds a new comment to a specified story.
 * Updates the 'comments' subcollection and increments 'commentsCount' on the story document.
 * @param {string} storyId - The ID of the story to comment on.
 * @param {string} commentText - The content of the comment.
 * @param {string} userId - The ID of the user posting the comment.
 * @param {string} userName - The display name of the user.
 */
async function addComment(storyId, commentText, userId, userName) {
    if (!currentUser) {
        alert('You must be logged in to comment.');
        return;
    }
    if (!commentText.trim()) {
        alert('Comment cannot be empty.');
        return;
    }

    const commentsCollectionRef = collection(db, `stories/${storyId}/comments`);
    const storyDocRef = doc(db, 'stories', storyId);

    try {
        await addDoc(commentsCollectionRef, {
            userId: userId,
            userName: userName,
            // Store comment in a map to support multiple languages
            commentContent: {
                [currentLanguage]: commentText,
                // Optionally store an English fallback if needed, or enforce language selection
                en: commentText // For simplicity, if not specific to language, use this as default
            },
            createdAt: new Date()
        });

        await updateDoc(storyDocRef, {
            commentsCount: increment(1) // Increment the comments count on the story
        });
        console.log(`Comment added to story ${storyId} by ${userName}`);

        // Update comments count on UI
        const commentsCountElement = document.getElementById(`comments-count-${storyId}`);
        if (commentsCountElement) commentsCountElement.innerText = parseInt(commentsCountElement.innerText) + 1;
        const btnCommentsCountElement = document.getElementById(`btn-comments-count-${storyId}`);
        if (btnCommentsCountElement) btnCommentsCountElement.innerText = parseInt(btnCommentsCountElement.innerText) + 1;

    } catch (error) {
        console.error('Error adding comment:', error);
        alert('Failed to add comment. Please try again.');
    }
}

/**
 * Fetches and displays comments for a given story within its comment section.
 * @param {string} storyId - The ID of the story whose comments are to be fetched.
 */
async function fetchComments(storyId) {
    const commentsListElement = document.getElementById(`comments-list-${storyId}`);
    if (!commentsListElement) return;

    commentsListElement.innerHTML = '<p>Loading comments...</p>'; // Show loading state for comments

    try {
        const commentsRef = collection(db, `stories/${storyId}/comments`);
        // Order comments by creation date, oldest first
        const q = query(commentsRef, orderBy('createdAt', 'asc'));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            commentsListElement.innerHTML = '<p>No comments yet. Be the first to comment!</p>';
            return;
        }

        commentsListElement.innerHTML = ''; // Clear loading state
        querySnapshot.forEach(commentDoc => {
            const comment = commentDoc.data();
            const commentElement = document.createElement('div');
            commentElement.className = 'single-comment';

            // Get comment content in the current language, with English as fallback
            const commentText = comment.commentContent?.[currentLanguage] ||
                                comment.commentContent?.en ||
                                'No comment content available.';

            commentElement.innerHTML = `
                <p><strong>${comment.userName || 'Anonymous'}</strong>: ${commentText}</p>
                <small>${new Date(comment.createdAt.toDate()).toLocaleString()}</small>
            `;
            commentsListElement.appendChild(commentElement);
        });
    } catch (error) {
        console.error('Error fetching comments:', error);
        commentsListElement.innerHTML = `<p class="error-message">Failed to load comments: ${error.message}</p>`;
    }
}


// -----------------------------------------------------------------------------
// 6. UI Event Handlers and Listeners
// -----------------------------------------------------------------------------

/**
 * Attaches event listeners to dynamically created story cards.
 * This function needs to be called *after* stories are rendered.
 */
function attachStoryCardEventListeners() {
    // Read Story buttons
    document.querySelectorAll('.read-story-button').forEach(button => {
        button.onclick = (event) => {
            const storyId = event.target.dataset.storyId;
            const fullContent = decodeURIComponent(event.target.dataset.fullContent);
            const isPaid = event.target.dataset.isPaid === 'true'; // Convert string to boolean
            const price = parseFloat(event.target.dataset.price);

            if (isPaid && price > 0 && !fullContent.includes('This is a paid story.')) {
                // This means the user HAS purchased and can see content.
                // In a real app, you might navigate to a new page or open a modal.
                // For simplicity, we'll display in an alert or a simple popup element.
                 alert(`Full Story Content (ID: ${storyId}):\n\n${fullContent}`);
            } else if (isPaid && price > 0) {
                 // User has NOT purchased (or not logged in), show the "buy to read" message
                 alert(`Story is paid: ${event.target.textContent}\n\n${fullContent}`);
            } else {
                 // Free story, show full content
                 alert(`Full Story Content (ID: ${storyId}):\n\n${fullContent}`);
            }
        };
    });


    // Like buttons
    document.querySelectorAll('.like-button').forEach(button => {
        button.onclick = async (event) => {
            const storyId = event.target.dataset.storyId;
            if (currentUser) {
                await toggleLike(storyId, currentUser.uid);
            } else {
                alert('Please log in to like stories.');
            }
        };
    });

    // Comment toggle buttons
    document.querySelectorAll('.comment-toggle-button').forEach(button => {
        button.onclick = (event) => {
            const storyId = event.target.dataset.storyId;
            const commentSection = document.getElementById(`comment-section-${storyId}`);
            if (!commentSection) return;

            if (commentSection.style.display === 'none') {
                commentSection.style.display = 'block';
                fetchComments(storyId); // Load comments when section is opened
            } else {
                commentSection.style.display = 'none';
            }
        };
    });

    // Submit comment buttons
    document.querySelectorAll('.submit-comment-button').forEach(button => {
        button.onclick = async (event) => {
            const storyId = event.target.dataset.storyId;
            const commentInput = document.getElementById(`comment-input-${storyId}`);
            if (!commentInput) return;

            const commentText = commentInput.value.trim();

            if (commentText && currentUser) {
                await addComment(storyId, commentText, currentUser.uid, currentUser.displayName || currentUser.email);
                commentInput.value = ''; // Clear input field
                fetchComments(storyId); // Refresh the comments list for that story
            } else if (!commentText) {
                alert('Comment cannot be empty.');
            } else {
                alert('Please log in to add comments.');
            }
        };
    });
}

/**
 * Sets the active language for the UI and story content.
 * Re-fetches stories to update displayed content in the new language.
 * @param {string} lang - The language code ('en' or 'si').
 */
function setLanguage(lang) {
    if (currentLanguage === lang) return; // No change needed

    currentLanguage = lang;

    // Update active state of language buttons
    langEnButton.classList.remove('active');
    langSiButton.classList.remove('active');
    if (lang === 'en') {
        langEnButton.classList.add('active');
    } else {
        langSiButton.classList.add('active');
    }

    // Re-fetch and re-render stories in the new language
    fetchStories();
    console.log(`Language set to: ${lang}`);
}


// --- Main Event Listeners (for static UI elements) ---
loginButton.addEventListener('click', signInWithGoogle); // Or signInWithEmailPassword for email/pass
// If you want both Google and Email/Password, you'd need separate buttons or a modal.
// For now, let's just make the existing login button do Google sign-in.
// If you add an "Email Login" button, link it to signInWithEmailPassword.

logoutButton.addEventListener('click', signOutUser);
langEnButton.addEventListener('click', () => setLanguage('en'));
langSiButton.addEventListener('click', () => setLanguage('si'));

// -----------------------------------------------------------------------------
// 7. Initial Load and Setup
// -----------------------------------------------------------------------------

// Ensure the DOM is fully loaded before trying to access elements
document.addEventListener('DOMContentLoaded', () => {
    setLanguage('en'); // Initialize with English language and fetch stories
});