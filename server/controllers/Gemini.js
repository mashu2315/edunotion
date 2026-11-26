const User = require("../models/User")
const Gemini = require("../models/Gemini")
const Chat = require("../models/Chat")
const {geminiGenerate} = require("../config/Gemini");

exports.getAIText = async (req,res)=>{
    try {
        const {data} = req.body;
        const id = req.user?.id;
        
        if(!id){
            return res.status(401).json({
                success:false,
                message:"please login to use assitant."
            })
        }
        
        if(typeof data !== "string" || !data.trim()){
            return res.status(400).json({
                success:false,
                message:"Please ask something?"
            })
        }

        const question = data.trim().slice(0, 4000);

        // Save user message to Chat collection
        await Chat.create({
            message: question,
            sender: "user",
            user: id,
        });

        // Recent chat turns provide conversational context only; EduAI's trusted
        // system instructions in Gemini.js remain authoritative.
        const recentMessages = await Chat.find({ user: id })
            .sort({ createdAt: -1 })
            .limit(13)
            .select("message sender")
            .lean();

        const history = recentMessages
            .reverse()
            .filter((message) => message.sender === "user" || message.sender === "bot")
            .slice(0, -1)
            .map((message) => ({
                text: message.message,
                sender: message.sender,
            }));

        // Get AI response
        let response = await geminiGenerate(question, history);

        // Save bot response to Chat collection
        await Chat.create({
            message: response,
            sender: "bot",
            user: id,
        });

        // Also save to Gemini collection for backward compatibility
        await Gemini.create({
            question,
            response,
            user: id,
        });

        return res.status(200).json({
            success:true,
            message:"EduAI response generated successfully",
            response,
        });

    } catch (err){
        console.log("Error in EduAI controller",err);
        res.status(500).json({
            success:false,
            message:"Internal Server error",
            error:err.message,
        })
    }
}

// Get chat history for the logged-in user
exports.getChatHistory = async (req, res) => {
    try {
        const id = req.user?.id;
        
        if(!id){
            return res.status(401).json({
                success:false,
                message:"please login to view chat history."
            })
        }

        // Get all messages for this user, sorted by creation date
        const messages = await Chat.find({ user: id })
            .sort({ createdAt: 1 }) // Sort by oldest first
            .select("message sender createdAt")
            .lean();

        // Transform messages to match frontend format
        const formattedMessages = messages.map(msg => ({
            text: msg.message,
            sender: msg.sender,
            timestamp: msg.createdAt,
        }));

        return res.status(200).json({
            success: true,
            message: "Chat history retrieved successfully",
            messages: formattedMessages,
        });

    } catch (err) {
        console.log("Error in getChatHistory controller", err);
        res.status(500).json({
            success: false,
            message: "Internal Server error",
            error: err.message,
        });
    }
}

// Clear chat history for the logged-in user
exports.clearChatHistory = async (req, res) => {
    try {
        const id = req.user?.id;
        
        if(!id){
            return res.status(401).json({
                success:false,
                message:"please login to clear chat history."
            })
        }

        await Chat.deleteMany({ user: id });

        return res.status(200).json({
            success: true,
            message: "Chat history cleared successfully",
        });

    } catch (err) {
        console.log("Error in clearChatHistory controller", err);
        res.status(500).json({
            success: false,
            message: "Internal Server error",
            error: err.message,
        });
    }
}