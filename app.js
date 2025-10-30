// Configuration
const CONFIG = {
    GROQ_API_KEY: localStorage.getItem('groqApiKey') || '',
    GROQ_API_URL: 'https://api.groq.com/openai/v1/chat/completions'
};



// DOM Elements
const recordBtn = document.getElementById('recordBtn');
const status = document.getElementById('status');
const conversation = document.getElementById('conversation');
const apiKeyInput = document.getElementById('apiKey');
const saveKeyBtn = document.getElementById('saveKey');


// Speech Recognition Setup
let recognition;
let isRecording = false;
let finalTranscript = '';

// Initialize Speech Recognition
function initSpeechRecognition() {
    if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
        alert('Speech recognition is not supported in your browser. Please use Chrome or Edge.');
        recordBtn.disabled = true;
        return;
    }
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;
    
    setupRecognitionHandlers();
}

// Setup Recognition Handlers
function setupRecognitionHandlers() {
    recognition.onstart = () => {
        console.log('🎤 Recording started');
        status.textContent = '🎤 Listening...';
        recordBtn.classList.add('recording');
        recordBtn.querySelector('.btn-text').textContent = '⏹️ Stop Recording';
        finalTranscript = '';
    };
    
    recognition.onresult = (event) => {
        let interimTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }
        
        status.textContent = finalTranscript + interimTranscript || 'Listening...';
    };
    
    recognition.onend = async () => {
        console.log('Recording ended');
        isRecording = false;
        recordBtn.classList.remove('recording');
        recordBtn.querySelector('.btn-text').textContent = '🎤 Press to Talk';
        
        if (finalTranscript && finalTranscript.trim()) {
            addMessage(finalTranscript, 'user');
            status.innerHTML = '<span class="loading-dots">Thinking</span>';
            
            try {
                const response = await getAIResponse(finalTranscript);
                addMessage(response, 'ai');
                
            } catch (error) {
                console.error('Failed to get AI response:', error);
                addMessage('Sorry, I encountered an error. Please check your API settings.', 'ai');
            }
            
            status.textContent = '';
        } else {
            status.textContent = 'No speech detected. Try again.';
            setTimeout(() => status.textContent = '', 3000);
        }
    };
    
    recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        isRecording = false;
        recordBtn.classList.remove('recording');
        recordBtn.querySelector('.btn-text').textContent = '🎤 Press to Talk';
        
        let errorMessage = 'Error: ';
        switch(event.error) {
            case 'no-speech':
                errorMessage += 'No speech detected';
                break;
            case 'not-allowed':
                errorMessage += 'Microphone access denied';
                break;
            case 'network':
                errorMessage += 'Network error';
                break;
            default:
                errorMessage += event.error;
        }
        status.textContent = errorMessage;
    };
}



// Toggle Recording
function toggleRecording() {
    if (!recognition) {
        initSpeechRecognition();
        return;
    }
    
    if (isRecording) {
        recognition.stop();
        isRecording = false;
    } else {
        try {
            recognition.start();
            isRecording = true;
        } catch (err) {
            if (err.message.includes('already started')) {
                recognition.stop();
                setTimeout(() => {
                    recognition.start();
                    isRecording = true;
                }, 100);
            }
        }
    }
}

// Add Message to Conversation
function addMessage(text, sender) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}-message`;
    messageDiv.textContent = text;
    conversation.appendChild(messageDiv);
    conversation.scrollTop = conversation.scrollHeight;
}

// ============= AI RESPONSE FUNCTIONS =============

// Main AI Response Function
async function getAIResponse(prompt) {
    console.log('Getting AI response for:', prompt);
    
    // Try Groq API if key is available
    if (CONFIG.GROQ_API_KEY && CONFIG.GROQ_API_KEY !== '') {
        try {
            const response = await getGroqResponse(prompt);
            return response;
        } catch (error) {
            console.error('Groq API failed:', error);
            // Fall back to local response
            return getLocalResponse(prompt);
        }
    }
    
    // Use local response if no API key
    return getLocalResponse(prompt);
}

// GROQ API (Fixed with correct model parameter)
async function getGroqResponse(prompt) {
    console.log('Using Groq API...');
    
    const requestBody = {
        "model": "groq/compound", // Using the correct model name
        "messages": [{
                "role": "system",
                "content": "You are giving a technican interview for Java Developer position. Answer the questions concisely and short answers only, WITHOUT using markdown formatting, tables, or special characters. Use plain text only with simple punctuation."
            },
            {
                "role": "user",
                "content": prompt
            }
        ],
        "temperature": 0.7,
        "max_tokens": 150,
        "top_p": 1,
        "stream": false
    };
    
    console.log('Sending request with body:', JSON.stringify(requestBody, null, 2));
    
    try {
        const response = await fetch(CONFIG.GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.GROQ_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody)
        });
        
        const responseText = await response.text();
        console.log('Response status:', response.status);
        
        if (!response.ok) {
            console.error('API Error Response:', responseText);
            
            if (response.status === 401) {
                throw new Error('Invalid API key. Please check your Groq API key.');
            } else if (response.status === 400) {
                throw new Error(`Bad Request: ${responseText}`);
            } else {
                throw new Error(`API Error: ${response.status}`);
            }
        }
        
        const data = JSON.parse(responseText);
        return data.choices[0].message.content;
        
    } catch (error) {
        console.error('Groq API Error:', error);
        throw error;
    }
}

saveKeyBtn.addEventListener('click', () => {
    const apiKey = apiKeyInput.value.trim();
    if (apiKey) {
        localStorage.setItem('groqApiKey', apiKey);
        CONFIG.GROQ_API_KEY = apiKey;
        apiKeyInput.value = '';
        status.textContent = '✅ API Key saved successfully!';
        
        // Test the API key
        testAPIKey(apiKey);
        
        setTimeout(() => status.textContent = '', 5000);
    } else {
        status.textContent = '❌ Please enter an API key';
        setTimeout(() => status.textContent = '', 5000);
    }
});



// Event Listeners
recordBtn.addEventListener('click', toggleRecording);

// Initialize on Load
window.addEventListener('load', async () => {
    console.log('Initializing app...');
    
    // Initialize speech recognition
    initSpeechRecognition();
    
    // Show instructions
    console.log(`
    🎤 Voice Assistant Ready!
    ========================
    1. Click the microphone button to start speaking
    2. Click again to stop and get a response
    3. For advanced AI responses, get a free API key from:
       https://console.groq.com/keys
    `);
});





// Handle page visibility changes
document.addEventListener('visibilitychange', () => {
    if (document.hidden && isRecording) {
        recognition.stop();
        isRecording = false;
    }
});




